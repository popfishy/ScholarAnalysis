# SuperMimic

<div class="review-route"><strong>复读入口</strong><ul><li><a href="#method">训练循环与公式</a>：仿真采样 → 拟合共享世界模型 → 用想象回报更新策略。</li><li><a href="#appendix-c">表 A.4 网络架构</a>和<a href="#hyperparameters">表 A.5 超参数</a>：查各网络的输入输出，以及 8 步拟合窗口和 32 步想象时域。</li><li><a href="#qa">阅读问答</a>：回顾冻结世界模型、终止概率、蒸馏和图 7。相关工作、实验细节、参考文献及数据附录按需展开。</li></ul></div>

<figure>
  <img src="files/figures/original-1.webp" alt="左：在世界模型中展开轨迹。右：SONIC 使用 128 张 L40 GPU 训练 168 小时；SuperMimic 使用 1 张 H100 GPU 训练 3 小时。">
  <figcaption>图 1：用学习得到的可微世界模型训练人形机器人的全身控制器，所用 GPU 小时数不到集群规模的无模型强化学习方法的千分之一（§4.1）。左：策略通过世界模型中的想象轨迹逐步改进。右：SONIC [1] 使用 128 张 L40 GPU 训练了 168 小时，本研究只用 1 张 H100 GPU 训练了 3 小时。</figcaption>
</figure>

<h2 id="abstract">摘要</h2>

跟踪大规模人体动作数据集已经成为实现通用且富有表现力的人形机器人全身控制的主要途径，但要覆盖大量动作，训练成本很高。现有流程采用无模型强化学习，通常要么通过有损蒸馏把针对各个动作训练的专家策略合并起来，要么直接投入集群级算力训练一个策略。SuperMimic 用一个可微世界模型描述所有动作共享的动力学，把学习成本分摊到各个动作上。它用标准刚体仿真器记录的状态转移数据拟合世界模型。世界模型和跟踪策略在同一个循环中训练；在世界模型中展开短段想象轨迹，再沿时间反向传播，就能为策略提供解析梯度。想象轨迹展开得快，再加上解析梯度，策略学习就更高效。SuperMimic 只在单张 GPU 上训练 3 小时，回报就超过了当前最先进的动作跟踪基线；该基线在 128 张 GPU 上训练了 7 天。SuperMimic 所用的 GPU 小时数不到基线的千分之一，在基准测试的 129,514 个动作中仅有 25 个失败，基线有 179 个失败。SuperMimic 在两张 GPU 上训练 9.8 小时后，失败数降为零。当动作数据的总时长从 1 小时扩展到 264 小时时，世界模型的预测误差保持稳定，达到目标回报所用的 GPU 小时数缓慢增长。我们的策略可以迁移到实体宇树 G1，在真机上完成多种动作，包括高难度的技巧动作。SuperMimic 消除了算力对扩大人形机器人全身控制规模的限制，使研究者能够在实际可行的成本下测量动作跟踪的规模定律。

**关键词：** 人形机器人、全身控制、基于模型的强化学习

<h2 id="intro">1 引言</h2>

人形机器人有望在为人类设计的环境中工作。要做到这一点，就需要能覆盖多种人体动作的全身控制器，例如移动、舞蹈、下蹲和恢复平衡。基于物理仿真的动作模仿为此训练强化学习策略，让它们跟踪参考动作片段 [2]；这些片段取自大规模动作捕捉（mocap）数据集 [1]。现有系统通常通过两种方法扩大动作覆盖范围：把许多针对特定片段的专家策略蒸馏到同一个控制器中 [3]，或直接在大型动作库上训练通用策略 [1]。这两种方法都能利用更多样的动作训练出能力更强的控制器，但动作覆盖得越广，计算成本就越高。例如，当前最先进的动作跟踪器 SONIC [1] 在 128 张 GPU 上训练约 168 小时，共消耗约 21,000 GPU 小时。参考动作虽然各不相同，但都遵循同一套人形机器人混合刚体动力学。无模型强化学习会用带噪声的仿真轨迹反复估计动作的后果，整个过程不会显式建模这一共同结构。因此，现有方法要覆盖更多动作，就得投入更多算力。

SuperMimic 用仿真器记录的状态转移数据拟合一个可微世界模型，从而减少这部分重复计算。它在学得的世界模型中展开短段想象轨迹，再沿时间进行反向传播（BPTT），就能算出策略的解析梯度。这样，整个动作捕捉库可以共用一个动力学模型，分摊学习成本。计算梯度只需对学得的模型求导，因此 SuperMimic 也能使用含有非光滑接触或采用不可微实现的刚体仿真器。SuperMimic 在单张 GPU 上训练 3 小时以内，归一化回报就超过了 SONIC 公开检查点的水平，所用 GPU 小时数不到其千分之一（§4.1）。在包含 129,514 个动作的基准测试中，SuperMimic 用一张 GPU 训练 3 小时后有 25 个动作失败，用两张 GPU 训练 9.8 小时后没有动作失败；作为比较，SONIC 公开的检查点有 179 个动作失败（附录 F）。数据集的总时长扩大到原来的 264 倍时，世界模型的预测误差保持稳定，SuperMimic 达到固定回报所需的算力也只缓慢增长。学得的策略可以迁移到实体宇树 G1。在一项关于下游接口的初步研究中，用强化学习训练的速度编码器优于蒸馏基线。

**贡献。**

- **用基于模型的强化学习（MBRL）训练可在真机上运行的人形机器人控制器。** 这类任务长期以无模型的近端策略优化（PPO）[4] 为主。我们证明，通过学得的可微世界模型沿时间反向传播，也能训练全身跟踪策略，所得控制器可以迁移到实体宇树 G1。
- **扩大控制规模不再受算力限制。** SuperMimic 只用一张 GPU 训练，回报就超过了使用集群的 PPO 流程 SONIC，所用 GPU 小时数不到 SONIC 的千分之一（§4.1）。动作库扩大时，训练成本只缓慢增长，因此不必依赖大规模 GPU 基础设施，也可以扩大人形机器人全身控制的规模。
- **分析计算成本下降的原因。** 我们发现，世界模型的三个特点降低了计算成本：数据集的总时长扩大到原来的 264 倍时，预测误差保持稳定；展开轨迹的速度是仿真器的 10 倍以上；使用解析梯度时，策略只需约六十四分之一的想象步数，就能达到在同一个世界模型上用 PPO 训练得到的最佳回报。
- **用强化学习训练下游控制接口，将训练方法扩展到蒸馏之外。** 在这项初步研究中，我们用同一个学得的世界模型训练下游目标编码器，训练信号来自该接口自身的任务奖励。与蒸馏基线相比，策略使用这个编码器时能更准确地跟踪速度指令。

<h2 id="related">2 相关工作</h2>

**基于物理仿真的大规模动作跟踪。** 基于物理仿真的动作模仿训练控制器，使其能在接触频繁的刚体动力学条件下复现参考动作。DeepMimic [2] 用无模型强化学习展示了虚拟角色富有表现力的动作技能，PHC [12] 将这种方法扩展到大型动作集，并实现了稳健的动作恢复。SONIC [1] 进一步证明，增加动作数据、策略容量和训练算力，可以训练出能迁移到实体人形机器人的通用控制器。这些结果表明，动作跟踪可以用来实现广泛的全身行为。但训练这类大规模动作跟踪器需要在仿真器中展开大量轨迹，占用大量算力。SuperMimic 通过学习所有动作共享的可微动力学模型来缓解这一瓶颈，使策略可以直接用解析梯度改进，省去无模型方法对梯度的轨迹采样估计。

<table>
  <caption><strong>表 1：不同方法及其各阶段训练策略的比较。</strong><br>“模仿”“潜变量”和“下游”各列表示相应阶段采用的训练策略。“任务信号”列表示训练下游接口所用的信号：接口自身的任务奖励（RL），或参考动作跟踪信号（Distill，蒸馏）。合并单元格表示其中的各阶段联合训练；相邻单元格未合并时，各阶段依次训练，每个阶段开始前先冻结上一阶段。<br>SVG(0)：随机价值梯度 [11]；BC：使用固定的专家轨迹进行离线行为克隆（DAgger 使用学生策略展开的轨迹）；CGD：分类器引导扩散；A2C：优势行动者–评论家；DAgger：数据集聚合。<br><sup>1</sup> 行为克隆使用已冻结的学习式动力学模型计算单步下一状态一致性项。<br><sup>2</sup> 目标编码器与跟踪器联合训练，使用动作跟踪奖励和潜变量对齐损失，不使用特定任务的奖励。</caption>
  <thead>
    <tr><th scope="col">方法</th><th scope="col">模仿</th><th scope="col">潜变量</th><th scope="col">下游</th><th scope="col">任务信号</th><th scope="col">实体机器人</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">NPMP [5]</th><td>SVG(0)</td><td>BC</td><td>SVG(0)</td><td>RL</td><td>✗</td></tr>
    <tr><th scope="row">ControlVAE [6]</th><td colspan="2">MBRL</td><td>MBRL</td><td>RL</td><td>✗</td></tr>
    <tr><th scope="row">PhysicsVAE [7]</th><td>PPO</td><td>BC<sup>1</sup></td><td>PPO</td><td>RL</td><td>✗</td></tr>
    <tr><th scope="row">PULSE [8]</th><td>PPO</td><td>DAgger</td><td>PPO</td><td>RL</td><td>✗</td></tr>
    <tr><th scope="row">MaskedMimic [9]</th><td>A2C</td><td colspan="2">DAgger</td><td>蒸馏</td><td>✗</td></tr>
    <tr><th scope="row">BeyondMimic [3]</th><td>PPO</td><td>DAgger</td><td>CGD</td><td>蒸馏</td><td>✓</td></tr>
    <tr><th scope="row">SONIC [1]</th><td colspan="3">PPO</td><td>蒸馏<sup>2</sup></td><td>✓</td></tr>
    <tr><th scope="row">LATENT [10]</th><td>PPO</td><td>DAgger</td><td>PPO</td><td>RL</td><td>✓</td></tr>
    <tr><th scope="row">SuperMimic</th><td colspan="3">MBRL</td><td>蒸馏 / RL</td><td>✓</td></tr>
  </tbody>
</table>

**用于运动控制的可微动力学模型。** SuperTrack [13] 学习了一个可微模型来近似仿真器，并通过该模型优化运动控制策略。ControlVAE [6] 联合学习动力学模型、技能的潜在表示和生成式控制器。MoConVQ [14] 将使用学习模型的训练方法扩展到离散动作表示，使用了数十小时的动作数据。SuperDyno [15] 用数万个动作片段训练可微神经网络动力学模型。这些方法证实，学习动力学模型并利用策略的解析梯度，可以大规模训练虚拟角色的控制器。在真机上，已有研究通过学习得到的世界模型训练四足机器人控制器，使其能够模仿动物动作 [16]。SuperMimic 将这条路线扩展到用单张 GPU 训练大规模人形机器人动作跟踪器，并将其从仿真迁移到真机。它的世界模型以仿真器的上下文信息为条件，部署后的策略网络则使用带噪声的本体感知观测和目标输入（§3.2）。我们评估了模型精度、轨迹展开吞吐量和可微策略更新对训练效率的贡献，并考察了动作覆盖范围扩大时预测误差的变化（§4.1–4.2）。我们也在真机上展示了所得控制器的运行效果（§4.4）。

<figure class="study-figure"><img src="files/figures/original-2.webp" alt="图 2：SuperMimic 训练循环">
<figcaption><strong>图 2：SuperMimic 训练循环。</strong>（1）当前策略 $\pi_\theta$ 在仿真中采集状态转移，并存入固定容量的回放缓冲区 $B$；新的状态转移会替换最早的记录。（2）从 $B$ 中采样 $k$ 步窗口，用于拟合可微世界模型（§3.2）。（3）冻结世界模型，在模型中想象 $H$ 步，并沿这段轨迹做时间反向传播，以改进策略；在同一阶段训练的价值网络 $V_\psi$ 为 $H$ 步之后的回报提供自举估计（§3.3）。虚箭头表示梯度；❄️ 表示冻结，🔥 表示训练。符号：目标 $g_t$（例如参考动作）、动作 $a_t$、动作噪声 $\epsilon_t$、观测 $o_t$、状态 $s$ 与预测状态 $\hat{s}$，以及仿真上下文 $\xi$（域随机化参数）。$L_{\mathrm{WM}}$ 是世界模型的损失，$\hat{\bar{o}}_t$ 是预测的无噪声观测，$\eta_t$ 是传感器噪声，$\hat{r}_{t+1}$ 是预测奖励，$\hat{J}(\theta)$ 是策略目标。</figcaption>
</figure>

**基于模型的策略优化与机器人部署。** Dreamer [17] 和 DreamerV3 [18] 都学习潜空间中的动力学，用想象轨迹训练行动者和评论家。TD-MPC [19] 则把短时域规划与终端价值预测结合起来。DayDreamer [20] 证明可以直接在实体机器人上学习世界模型。SHAC [21] 用可微仿真进行短时域的行动者–评论家更新，启发了 SuperMimic 利用评论家进行自举的目标函数。使用解析梯度的机器人控制也可以把简化的可微代理模型与高保真的前向仿真器结合起来。已有研究在四足机器人的移动控制中展示了这种做法 [22]。DMO [23] 将轨迹展开与求导分开处理：先在仿真器中展开轨迹，再通过学得的动力学模型反向传播。这样做可以减轻模型误差的累积，DMO 报告的样本效率比 PPO 高约一个数量级。但 DMO 每次更新策略都要用仿真器生成新的轨迹，而且每个策略只学习一项任务。SuperMimic 把轨迹展开和反向传播都放在同一个学得的世界模型中，并让多个动作共用该模型。虽然这样会引入一定的模型误差，但展开轨迹的速度不再受仿真器吞吐量限制（§4.2），相应的计算成本也能分摊到多个动作上。

RWM [24] 和 RWM-U [25] 证明，在学得的神经网络仿真器中训练的策略能够迁移到实体机器人。两种方法都在想象轨迹上用 PPO 优化策略；RWM-U 另外使用了带不确定性惩罚的离线优化。与 MAAC [26] 和 PWM [27] 一样，SuperMimic 通过学得的动力学模型对回报求导，从而优化策略。SuperMimic 用自身策略在训练过程中收集的数据拟合世界模型，省去了 PWM、RWM 和 RWM-U 使用其他策略的轨迹预训练世界模型的步骤。

**可复用的动作表征与下游控制。** 可复用的控制器通过下游目标接口，把动作跟踪用于其他控制任务（表 1）。NPMP [5] 和 PhysicsVAE [7] 从专家行为中学习潜在的运动表征；PULSE [8] 和 LATENT [10] 用学得的动作表征训练下游强化学习策略。MaskedMimic [9] 通过动作补全支持局部身体目标和多模态目标，BeyondMimic [3] 则以分类器引导的扩散模型实现目标跟踪。SONIC [1] 用动作跟踪奖励和潜变量对齐损失，将目标编码器与跟踪器一起训练。ControlVAE [6] 冻结技能控制器，通过学得的动力学模型优化下游任务策略。SuperMimic 通过同一个动力学模型联合训练各目标专用的编码器和共享解码器（附录 B）。每种目标接口可以用参考动作跟踪奖励训练，也可以用接口自身的任务奖励。初步研究将速度接口与动作跟踪接口同时训练，两种奖励各做一组实验（§4.5）。

<h2 id="method">3　方法</h2>

<h3 id="loop">3.1　SuperMimic 训练循环</h3>

SuperMimic 在包含多种技能的动作库上训练一个以目标为条件的全身控制器，并支持多种目标接口。它用一个可微世界模型描述人形机器人共用的动力学，并通过短程的想象轨迹改进策略。每轮训练依次经过三个阶段（图 2）。首先，当前策略在仿真器中采集状态转移，并存入回放缓冲区。其次，我们用回放缓冲区中的短窗口拟合可微世界模型。最后，冻结世界模型，对模型中想象得到的回报做反向传播，以改进策略。每条想象轨迹都按 Dyna 的方式 [28, 29] 从回放缓冲区中的一个状态出发。整个训练过程中都会更新缓冲区、模型和策略，因此动力学模型与控制器会在同一训练循环中改进（算法 A.1，附录 D）。先前策略采集的状态转移仍可用于拟合世界模型，因为动力学不会随采集这些数据的策略变化。

我们用 $\mathcal{M}$ 表示以目标为条件的部分可观测马尔可夫决策过程（POMDP），并简记状态为 $s_t$、目标为 $g_t$、动作为 $a_t$。状态 $s_t$ 给出本体感觉观测 $o_t$ 和终止标记 $d_t$，当 $s_t$ 为终止状态时，$d_t=1$。在状态 $s_t$ 下执行动作 $a_t$ 会得到奖励 $r_{t+1}$ 与下一状态 $s_{t+1}$。策略是确定性的，即 $a_t=\pi_\theta(o_t,g_t)$，其中 $a_t$ 给出归一化的关节设定值；跟踪动作时，$g_t$ 从参考动作中读取。采集数据时，仿真器执行加入动作噪声 $\epsilon_t\sim\rho_\epsilon$ 后的动作 $a_t+\epsilon_t$，回放缓冲区存储实际执行的这个带噪声动作。噪声扩大了拟合世界模型时覆盖的动作范围，仅用于模型拟合，可以不加。回报采用软存活权重，令 $c_0=1$、$c_{t+1}=c_t(1-d_{t+1})$，则 $J(\theta)=\mathbb{E}[\sum_{t\ge 0}\gamma^t c_t r_{t+1}]$，其中折扣因子 $\gamma\in[0,1)$。仿真器记录二值的终止标记，所学模型则预测终止概率 $\hat{d}_t\in[0,1]$，使想象轨迹中的存活权重保持可微。全文用帽号标记世界模型中与仿真器变量对应的量。我们还将观测拆为 $o_t=\bar{o}_t+\eta_t$，其中 $\bar{o}_t$ 是无噪声观测，$\eta_t\sim\rho_\eta$ 是已知的观测噪声，在世界模型之外采样。附录 A 给出了完整的空间定义和奖励定义。

默认接口跟踪完整的参考动作。速度等其他目标接口共用所学的动力学模型，并与动作跟踪接口联合训练（附录 B）。

<h3 id="model">3.2　学习可微世界模型</h3>

仿真器中的多刚体关节系统动力学已知，但仿真器不一定提供梯度。因此，SuperMimic 学习一个可微的代理模型，为 §3.3 中的时间反向传播（BPTT）更新提供预测值和雅可比矩阵，从而计算策略梯度。这样得到的解析策略梯度是仿真中期望回报的代理目标的梯度。仿真器中随机性的来源已知，因此世界模型可以保持确定性：它以每个回合的仿真上下文 $\xi$（摩擦、校准偏差和躯干质心）为条件，并预测无噪声观测 $\bar{o}_t$。

世界模型包含一个学习得到的动力学模型，以及奖励、观测和终止预测三个输出头。每个输出头都可以通过学习得到，也可以解析计算：

$$
\hat{s}_{t+1}=f_\omega(\hat{s}_t,a_t,\xi),\qquad
\hat{r}_{t+1}=r_\omega(\hat{s}_t,a_t,g_t),\qquad
\hat{\bar{o}}_t=g_\omega(\hat{s}_t,\xi),\qquad
\hat{d}_t=d_\omega(\hat{s}_t,g_t).
$$

我们用长度为 $k$ 步的自回归回放窗口（$k=8$）拟合网络权重 $\omega$。以日志中的状态 $\hat{s}_0=s_0$ 为起点，按日志中记录的动作向前推演，并最小化

$$
L_{\mathrm{WM}}(\omega)=\mathbb{E}_B\sum_{j=1}^{k}\left[\lVert\hat{s}_j-s_j\rVert^2+(\hat{r}_j-r_j)^2+\lVert\hat{\bar{o}}_j-\bar{o}_j\rVert^2+\operatorname{BCE}(\hat{d}_j,d_j)\right],
\tag{1}
$$

其中，通过解析计算得到的输出头不设损失项。$r_j$ 是仿真器给出的奖励，$d_j\in\{0,1\}$ 是仿真器记录的终止标签，$\operatorname{BCE}$ 是二元交叉熵。

<h3 id="policy">3.3　通过世界模型学习策略</h3>

每次更新策略时，我们固定世界模型的权重 $\omega$，用 $H=32$ 步的想象轨迹优化 $\pi_\theta$ 和 $V_\psi$。价值网络 $V_\psi$ 估计第 $H$ 步之后的回报，因此世界模型只须在这 $H$ 步内达到所需的预测精度。想象时域长于拟合模型时使用的 $k$ 步回放窗口（§3.2）。实际运行中，即使不限制推演长度，所学模型也能保持稳定，因为 $k$ 步自回归拟合训练模型纠正自身的预测误差。

每条想象轨迹都从回放缓冲区采样状态 $s_0\sim\rho_0$ 作为起点，并使用该状态对应的仿真上下文 $\xi$。在第 $t$ 步，模型输出 $\hat{\bar{o}}_t$，我们重新加入传感器噪声 $\eta_t\sim\rho_\eta$，然后策略输出动作 $a_t=\pi_\theta(\hat{\bar{o}}_t+\eta_t,g_t)$。想象轨迹上的策略目标为

$$
\hat{J}(\theta)=\mathbb{E}_{s_0\sim\rho_0,\,\pi_\theta}\left[\sum_{t=0}^{H-1}\gamma^t\hat{c}_t\hat{r}_{t+1}+\gamma^H\hat{c}_H V_\psi(\hat{s}_H,g_H,\xi)\right].
\tag{2}
$$

在动作跟踪任务中，奖励 $r_{t+1}$ 采用 BeyondMimic [3] 的动作跟踪奖励，但去掉了自碰撞惩罚（附录 A）。

世界模型可微，因此 BPTT 可以利用模型关于 $\hat{s}_t$ 和 $a_t$ 的雅可比矩阵，沿 $H$ 个想象步骤计算一阶梯度 $\nabla_\theta\hat{J}$。PPO 将动力学视为黑盒，用采样动作的优势对随机策略的得分函数 $\nabla_\theta\log\pi_\theta$ 加权，得到似然比估计。BPTT 直接对每个动作求回报的导数，因此在时域较短时，所得梯度的方差远低于 PPO 的估计。

价值网络 $V_\psi$ 拟合广义优势估计 [30] 所得的回报。这些回报只根据想象轨迹中的状态转移，沿时间逆序计算：

$$
L_V(\psi)=\mathbb{E}\sum_{t=0}^{H-1}(V_t-\hat{R}_t)^2,\qquad
\hat{R}_t=\hat{r}_{t+1}+\gamma(1-\hat{d}_{t+1})\bigl[(1-\lambda)V_{t+1}+\lambda\hat{R}_{t+1}\bigr],
\tag{3}
$$

其中 $V_t=V_\psi(\hat{s}_t,g_t,\xi)$。递推从 $\hat{R}_H=V_H$ 开始，$V_H$ 是价值网络对想象时域之后回报的估计。每条想象轨迹的目标值 $\hat{R}_t$ 只计算一次，拟合 $\psi$ 时保持不变。

策略与价值网络的更新共同构成短时域的行动者–评论家方法，沿用了 SHAC [21] 的思路。SHAC 通过可微仿真器做反向传播。SuperMimic 用存活权重 $\hat{c}_t$ 代替 SHAC 的硬终止机制，其价值网络也不使用指数移动平均目标网络。以往用解析梯度训练的动作跟踪控制器往往省略价值网络，仅优化 $H$ 步奖励之和 [13, 6, 31]。不使用价值网络，训练也能达到相近的标称跟踪回报，但不做自举的目标更短视。受到扰动后，恢复动作或保持平衡的奖励可能出现在想象窗口之外，这时价值网络就很重要（§4.3）。

<h2 id="evidence">4 实验结果</h2>

我们表明，与基于 PPO 的训练流程相比，SuperMimic 更易扩展，并找出了支撑这种扩展能力的世界模型特性。我们还展示了向真实 Unitree G1 机器人的迁移，并报告了下游目标接口的初步研究。实验采用 MuJoCo Warp [32] 仿真器，它是 MuJoCo [33] 的 GPU 实现。文中报告的计算成本均在 Lambda 按需实例的 NVIDIA H100（80 GB SXM5）GPU 上测得。我们用多个随机种子运行实验，发现训练非常稳定，并将此归因于动作跟踪在每一步都提供了密集奖励。因此，图中没有报告不同随机种子带来的波动。归一化回报（下文简称“回报”）是将整个回合各步的奖励不经折扣直接相加，再除以该总和所能达到的最大值。因此，如果策略提前终止回合，所得分数就会较低。

### 4.1 SuperMimic 以远少于 SONIC 的 GPU 小时数达到同等跟踪水平

我们将 SuperMimic 与 SONIC 比较。SONIC 是已发表的 PPO 训练流程，使用了一个配有 128 块 GPU 的集群。两种方法都采用 BeyondMimic 的动作跟踪框架 [3]，因此在已有的公开结果中，SONIC 是最接近的对照。在单块 GPU 上训练不超过 3 小时，SuperMimic 的归一化回报就超过了 SONIC 公开的检查点（图 3(a)）。在包含 129,514 个动作的共同基准上，SuperMimic 跟踪失败的动作也更少：单块 GPU 训练 3 小时后有 25 个，使用两块 GPU 训练 9.8 小时后减至 0 个；SONIC 公开的检查点有 179 个（附录 F）。3 小时是我们给出的保守估计。从这一时刻起，无论比较回报还是失败动作数，SuperMimic 的每个检查点都优于 SONIC，且领先幅度至少达到 SuperMimic 最佳结果与 SONIC 之间差距的一半。因此，SuperMimic 的实际用时不到 SONIC 的 1/50，GPU 小时数不到 SONIC 的 1/1000。

**计算成本核算。** 上述倍数按两项开销计算：SONIC 报告使用 128 块 NVIDIA L40 GPU 训练 7 天（约 21,000 GPU 小时），SuperMimic 在单块 NVIDIA H100 上训练不超过 3 小时即超过 SONIC 公开检查点的回报。实际用时相差约 56 倍（> 50 倍），GPU 小时数相差约 7200 倍（> 1000 倍）。这 3 小时涵盖完整的训练循环；检查点评估在训练后进行，不计入其中。SuperMimic 使用 BONES-SEED [34] 的 264.56 小时动作数据训练。BONES-SEED 是 SONIC 数据的公开子集，时长约为 SONIC 所用 611 小时的 1/2.3。两者的 GPU 型号也不同：按峰值吞吐量计算，H100 的 FP32 性能为 L40 的 0.74 倍，张量核心性能为 L40 的 5.5 倍。两次训练各达到了多少峰值吞吐量尚不清楚。不过，约 2.3 倍的数据量差异和最多 5.5 倍的 GPU 峰值吞吐量差异，不足以解释 GPU 小时数上 1000 倍的差距。

图 4(a) 给出了在 LAFAN1 [35] 上的受控比较。基线 PPO-Sim 是在仿真器中训练的 PPO。PPO-Sim 与 SuperMimic 使用相同的动作、观测、奖励、终止条件、域随机化、演员和评论家网络规模以及评估流程。PPO-Sim 沿用 BeyondMimic 的 PPO 超参数 [3]，每块 GPU 使用 8192 个并行环境，是 SuperMimic 的两倍。PPO-Sim 用仿真器采样得到的轨迹估计策略梯度；SuperMimic 则沿世界模型生成的轨迹对想象回报做反向传播。SuperMimic 在单块 GPU 上训练不超过 1.2 小时就达到 0.82 的评估回报。PPO-Sim 在 18 小时的预算内未能达到这一回报，最终回报在使用 1、4、8 块 GPU 时分别为 0.60、0.70 和 0.72。因此，从 4 块 GPU 增至 8 块几乎没有帮助。

图 3(b, c) 表明，随着数据集时长增加，SuperMimic 达到目标回报所需的 GPU 小时数增长缓慢。在同一组实验中，世界模型的预测误差保持稳定。第 4.2 节将这两个趋势归因于同一个世界模型在多个动作之间复用了对共同动力学的学习成果。

<figure class="study-figure"><img src="files/figures/original-3.webp" alt="图 3：SONIC 与 SuperMimic 的归一化回报，以及不同数据集时长下达到目标回报的计算量和世界模型的 8 步预测误差。">
<figcaption>图 3：SuperMimic 以远少于 SONIC 的 GPU 小时数取得更高的跟踪回报。(a) SuperMimic 使用一块或两块 H100 GPU，所得回报均超过 SONIC 公开检查点的回报（虚线）。三者均在同一个包含 129,514 个动作（264 小时）的基准上评分。图中两行计算预算比较了 SuperMimic（圆点）和 SONIC（菱形）：SuperMimic 的实际用时不到 SONIC 的 1/50，GPU 小时数不到 SONIC 的 1/1000。(b, c) 在同一组改变数据集时长的实验中，数据集从 1 小时增至 264 小时，达到目标回报所需的 GPU 小时数 (b) 增长缓慢，世界模型的 8 步预测误差 (c) 保持在 0.007–0.011。这与同一个世界模型在多个动作之间复用共同的身体动力学和接触动力学相符。预测误差只计入状态误差，用预先定义的标称误差归一化，并在生成策略轨迹时在线测量。</figcaption>
</figure>

<figure class="study-figure"><img src="files/figures/original-4.webp" alt="图 4：SuperMimic 与 PPO-Sim 的回报曲线，以及使用和不使用评论家时，不同想象时域对应的训练回报与达标时间。">
<figcaption>图 4：在受控比较中，SuperMimic 比 PPO-Sim 更快取得更高的回报；评论家使策略能够采用更短的想象时域。所有实验均使用 LAFAN1（40 个片段，共 2.45 小时）。(a) SuperMimic 在单块 GPU 上通过其世界模型对想象回报做反向传播；PPO-Sim 使用 1、4 或 8 块 GPU 在仿真器中运行 PPO（第 4.1 节）。曲线上的每个点对应一个保存的检查点，其分数在全部 40 个片段上测得。(b, c) 对每个想象时域 H，分别给出使用和不使用评论家时的最终训练回报 (b)，以及训练回报达到 0.82 所用的实际小时数 (c)。(a) 和 (b) 中的虚线标记了 0.82 这一目标回报。训练回报来自训练回合。这些回合的初始状态按基于回报的重置采样方法（附录 D.1）选取，而且会在训练过程中变化，因此训练回报与 (a) 中的检查点评分不同。(c) 中的叉号表示在该时域下未达到 0.82 的回报：H = 8 时两种版本均未达到，H = 16 时不使用评论家的版本未达到。阴影带标出了默认值 H = 32。</figcaption>
</figure>

### 4.2 学到的世界模型的特性

这些结果建立在学到的世界模型 $f_\omega$ 的三项特性上：动作库扩大时，模型仍能保持预测精度；模型生成轨迹的速度快，且生成过程可微。

**同一个模型在整个动作库中复用所学的动力学。** 图 3(c) 显示，当数据集从 1 小时增至 264 小时时，世界模型的 8 步预测误差保持在 0.007 到 0.011 之间。所有动作都由同一个人形机器人执行，因此新增片段提供了更多关于共同的身体动力学和接触动力学的观测，而无须扩大模型容量。这与达到目标回报所需计算量增长缓慢的现象相符（第 4.1 节）。

**想象加快了轨迹生成。** 在策略优化过程中，轨迹的生成速度决定了更新的计算开销。图 5(a) 显示，在实际采用的批量大小下，世界模型的运行速度超过 MuJoCo Warp 的 10 倍，在 64k 个并行环境下达到 62 倍。

<figure class="study-figure"><img src="files/figures/original-5.webp" alt="图 5：世界模型与 MuJoCo Warp 的每秒步数，以及 SuperMimic 和 PPO-WM 的训练回报随想象步数的变化。">
<figcaption>图 5：想象轨迹生成得快，而且生成过程可微。(a) 在一块 H100 上，采用实际使用的批量大小（阴影区域，2k–16k 个并行环境）时，世界模型的运行速度超过 MuJoCo Warp 的 10 倍；并行环境数增至 64k 时，MuJoCo Warp 的吞吐量已趋于平稳，速度差距扩大到 62 倍。一步是 50 Hz 控制频率下的一个控制步，MuJoCo Warp 将其分为四个 5 毫秒的子步来计算。世界模型采用 SuperMimic 训练时使用的 TF32 精度。(b) 在 LAFAN1 [35] 的行走、跑步和冲刺动作上，采用演员–评论家更新的 SuperMimic 达到 PPO 在世界模型轨迹上训练（PPO-WM）所得的最佳训练回报时，所用的想象步数约为 PPO-WM 的 1/64。PPO-WM 使用四种批量大小（并行轨迹数 × 每条轨迹的步数），其中 16k × 32 的效果最好。每条曲线均以想象步数的十进对数为横轴，在左右各 0.05 的窗口中做居中移动平均。</figcaption>
</figure>

**一阶梯度所需的想象步数更少。** 图 5(b) 通过消融实验单独检验了一阶策略更新带来的收益。SuperMimic 达到 PPO-WM 最佳回报时，所用的想象步数约为 PPO-WM 的 1/64，因此，收益并不只来自更快的轨迹生成。

### 4.3 评论家缩短想象时域并帮助机器人受推后恢复

图 4(b, c) 分别在使用和不使用评论家的情况下测试了多个 $H$ 值。没有评论家时，训练在 $H \leq 16$ 的情况下失败。使用评论家后，$H = 16$ 时可达到不使用评论家且 $H = 32$ 时的水平；$H = 32$ 时最快达到 0.82 的回报。将 $H$ 从 64 增加到 128 后，达到该回报的时间接近原来的三倍，最终回报也有所降低。$H = 128$ 是一块 H100 能容纳的最长想象时域。即使在回报相当时，评论家也会改变策略的行为。机器人在仿真中保持静止的 T 字姿势，对其施加 0.5–4 m/s 的速度扰动后，使用评论家的策略能在 0.5–2.4 秒内恢复稳定。不使用评论家的策略始终无法恢复稳定：即使扰动只有 0.5 m/s，机器人也会一直踉跄；扰动达到 4 m/s 时则会摔倒。

### 4.4 向真实机器人的迁移

同一个通用动作跟踪器无需针对单个动作调参，就可部署到真实的 Unitree G1 机器人上（图 6）。四个动作涵盖移动（跨步跳）、躯干和四肢均接触地面的多接触全身动作（侧滚），以及特技动作（90° 翻转和原地 360° 翻转）。

### 4.5 下游任务：强化学习编码器与蒸馏基线的比较

SuperMimic 同时训练下游目标编码器和动作跟踪接口，两者共用一个解码器和世界模型（附录 B）。我们对下游接口的研究尚处于初步阶段。我们通过世界模型，利用速度跟踪奖励训练一个速度编码器。对照采用蒸馏基线，即利用动作跟踪奖励训练速度编码器，所用指令从参考动作中读取。图 7 在覆盖速度空间的 672 个阶跃响应上评估了这两种编码器（附录 G）。强化学习编码器在其中 650 个响应上的稳态误差更小，蒸馏编码器在 15 个响应上的稳态误差更小。只有蒸馏编码器导致机器人摔倒，发生在动作库几乎没有对应数据的七次快速转向中。

<figure class="study-figure"><img src="files/figures/original-6.webp" alt="图 6：真实 Unitree G1 依次演示跨步跳、侧滚、90° 翻转和原地 360° 翻转，各组画面相邻帧的时间间隔分别为 0.2、0.3、0.2 和 0.2 秒。">
<figcaption>图 6：通过学到的世界模型训练的同一个通用动作跟踪器可迁移到真实的 Unitree G1 机器人上。(a) 跨步跳，(b) 侧滚，(c) 90° 翻转，(d) 原地 360° 翻转。</figcaption>
</figure>

<figure class="study-figure"><img src="files/figures/original-7.webp" alt="图 7：三个面板分别比较横向与前向速度、偏航角速度与前向速度、偏航角速度与横向速度这三个指令平面上的跟踪误差。">
<figcaption>图 7：采用强化学习训练的速度编码器的策略比蒸馏基线更准确地跟踪阶跃指令。每个面板显示指令空间的一个平面，第三个分量为零。每个圆环表示一条指令。外圆盘的面积正比于两种策略对该指令的阶跃响应中较大的相对稳态误差，内孔的面积正比于较小的误差；颜色标出表现更好的策略。详见附录 G。</figcaption>
</figure>

<h2 id="conclusion">5 结论</h2>

SuperMimic 使算力不再成为扩展人形机器人全身控制的瓶颈。一个学到的可微世界模型就能捕捉所有动作共有的动力学。通过该模型进行时间反向传播，就能用同一个策略学习整个数据集中的动作，分摊训练开销。该策略只用一块 GPU 就能训练，所获回报超过用 128 块 GPU 的集群训练的策略，并可迁移到真实的 Unitree G1 机器人。在受控实验中，训练成本随着数据集时长增加而缓慢增长。同一个世界模型可以直接用下游速度接口自身的任务奖励来训练该接口。如今，每次实验只需一块 GPU，就能以可负担的成本测量动作跟踪的扩展规律。

<h2 id="limitations">6 局限与未来工作</h2>

- **对多接口训练的研究尚不充分。** 我们同时训练速度编码器和动作跟踪器，但速度跟踪奖励只更新速度编码器，不更新共享解码器（附录 B）。因此，同时训练与先训练动作跟踪器、再训练速度编码器等效，可能没有必要。让速度跟踪奖励也更新解码器以后，同时训练是否有益，尚未经过检验。
- **动力学只从仿真中学习。** 世界模型只从仿真器的状态转移中学习。真实机器人的数据可用于改进世界模型，模型的可微性也可用于系统辨识。
- **尚未涉及地形或物体交互。** SuperMimic 只在平地上训练。我们正在将它扩展到地形和物体交互。

<h2 id="acknowledgments">致谢</h2>

感谢 Bike Zhang、Sangli Teng、Nima Rahmanian、Songbo Hu 和 Zhongyu Li 提供有益的讨论并协助开展实验。Komatsu、BAIR Center for Humanoid Intelligence、Apple 和 RAI Institute 为这项工作提供了部分支持。感谢 Lambda 为本项目赞助计算资源。动作数据由 Bones Studio（https://bones.studio/）提供。Pieter Abbeel 和 Koushil Sreenath 同时担任加州大学伯克利分校教授和 Amazon Scholars。本文所述工作在加州大学伯克利分校完成，与 Amazon 无关。

<h2 id="references">参考文献</h2>

<ol class="paper-references">
<li id="ref-1">Z. Luo, Y. Yuan, T. Wang, C. Li, F. Castañeda, S. Chen, Z.-A. Cao, J. Li, D. Minor, Q. Ben, J. Park, D. Sami, Z. Wang, X. Da, R. Ding, C. Hogg, L. Song, E. Lim, E. Jeong, T. He, H. Xue, W. Xiao, S. Yuen, J. Kautz, Y. Chang, U. Iqbal, L. Fan, and Y. Zhu. SONIC: Supersizing motion tracking for natural humanoid whole-body control. Science Robotics, 11(117):eaed4592, 2026. doi:10.1126/scirobotics.aed4592.</li>
<li id="ref-2">X. B. Peng, P. Abbeel, S. Levine, and M. van de Panne. DeepMimic: Example-guided deep reinforcement learning of physics-based character skills. ACM Transactions on Graphics, 37 (4):143:1–143:14, 2018. doi:10.1145/3197517.3201311.</li>
<li id="ref-3">Q. Liao, T. E. Truong, X. Huang, Y. Gao, G. Tevet, K. Sreenath, and C. K. Liu. BeyondMimic: From motion tracking to versatile humanoid control via guided diffusion. Science Robotics, 11(117):eadx8924, 2026. doi:10.1126/scirobotics.adx8924.</li>
<li id="ref-4">J. Schulman, F. Wolski, P. Dhariwal, A. Radford, and O. Klimov. Proximal policy optimization algorithms. arXiv preprint arXiv:1707.06347, 2017. URL https://arxiv.org/abs/1707.06347.</li>
<li id="ref-5">J. Merel, L. Hasenclever, A. Galashov, A. Ahuja, V. Pham, G. Wayne, Y. W. Teh, and N. Heess. Neural probabilistic motor primitives for humanoid control. In International Conference on Learning Representations, 2019. URL https://openreview.net/forum?id=BJl6TjRcY7.</li>
<li id="ref-6">H. Yao, Z. Song, B. Chen, and L. Liu. ControlVAE: Model-based learning of generative controllers for physics-based characters. ACM Transactions on Graphics (TOG), 41(6):1–16, 2022. doi:10.1145/3550454.3555434.</li>
<li id="ref-7">J. Won, D. Gopinath, and J. Hodgins. Physics-based character controllers using conditional VAEs. ACM Transactions on Graphics (TOG), 41(4):1–12, 2022. doi:10.1145/3528223.3530067.</li>
<li id="ref-8">Z. Luo, J. Cao, J. Merel, A. Winkler, J. Huang, K. Kitani, and W. Xu. Universal humanoid motion representations for physics-based control. In International Conference on Learning Representations, volume 2024, pages 56766–56782, 2024. URL https://proceedings.iclr.cc/paper_files/paper/2024/hash/fb19caf91f4966e426026685028cb73a-Abs tract-Conference.html.</li>
<li id="ref-9">C. Tessler, Y. Guo, O. Nabati, G. Chechik, and X. B. Peng. MaskedMimic: Unified physicsbased character control through masked motion inpainting. ACM Transactions On Graphics (TOG), 43(6):1–21, 2024. doi:10.1145/3687951.</li>
<li id="ref-10">Z. Zhang, H. Lu, Y. Lian, Z. Chen, Y. Liu, C. Lin, H. Xue, Z. Zeng, Z. Qi, S. Zheng, Q. Luan, J. Wang, J. Xing, H. Wang, and L. Yi. Learning athletic humanoid tennis skills from imperfect human motion data. In Proceedings of the IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS), 2026. URL https://arxiv.org/abs/2603.12686.</li>
<li id="ref-11">N. Heess, G. Wayne, D. Silver, T. Lillicrap, T. Erez, and Y. Tassa. Learning continuous control policies by stochastic value gradients. In Advances in Neural Information Processing Systems, volume 28, pages 2944–2952, 2015. URL https://proceedings.neurips.cc/paper/2015/hash/148510031349642de5ca0c544f31b2ef-Abstract.html.</li>
<li id="ref-12">Z. Luo, J. Cao, A. Winkler, K. Kitani, and W. Xu. Perpetual humanoid control for real-time simulated avatars. In Proceedings of the IEEE/CVF International Conference on Computer Vision, pages 10895–10904, 2023. URL https://openaccess.thecvf.com/content/ICCV2023/html/Luo_Perpetual_Humanoid_Control_for_Real-time_Simulated_Avat ars_ICCV_2023_paper.html.</li>
<li id="ref-13">L. Fussell, K. Bergamin, and D. Holden. SuperTrack: Motion tracking for physically simulated characters using supervised learning. ACM Transactions on Graphics (TOG), 40(6):1–13, 2021. doi:10.1145/3478513.3480527.</li>
<li id="ref-14">H. Yao, Z. Song, Y. Zhou, T. Ao, B. Chen, and L. Liu. MoConVQ: Unified physics-based motion control via scalable discrete representations. ACM Transactions on Graphics (TOG), 43(4):1–21, 2024. doi:10.1145/3658137.</li>
<li id="ref-15">Y. Lei, Z. Luo, T. He, J. Cao, G. Shi, and K. Kitani. Scalable humanoid whole-body control via differentiable neural network dynamics. In ICLR 2025 Workshop on World Models: Understanding, Modelling and Scaling, 2025. URL https://openreview.net/pdf/b3031990328dd52267a571b265c15328bf6d6120.pdf.</li>
<li id="ref-16">H. Shi, T. Li, Q. Zhu, J. Sheng, L. Han, and M. Q.-H. Meng. An efficient model-based approach on learning agile motor skills without reinforcement. In IEEE International Conference on Robotics and Automation (ICRA), pages 5724–5730, 2024. doi:10.1109/ICRA57147.2024.10611560.</li>
<li id="ref-17">D. Hafner, T. Lillicrap, J. Ba, and M. Norouzi. Dream to control: Learning behaviors by latent imagination. In International Conference on Learning Representations, 2020. URL https://openreview.net/forum?id=S1lOTC4tDS.</li>
<li id="ref-18">D. Hafner, J. Pasukonis, J. Ba, and T. Lillicrap. Mastering diverse control tasks through world models. Nature, 640(8059):647–653, 2025. doi:10.1038/s41586-025-08744-2.</li>
<li id="ref-19">N. Hansen, X. Wang, and H. Su. Temporal difference learning for model predictive control. In K. Chaudhuri, S. Jegelka, L. Song, C. Szepesvari, G. Niu, and S. Sabato, editors, Proceedings of the 39th International Conference on Machine Learning, volume 162 of Proceedings of Machine Learning Research, pages 8387–8406. PMLR, 17–23 Jul 2022. URL https://proceedings.mlr.press/v162/hansen22a.html.</li>
<li id="ref-20">P. Wu, A. Escontrela, D. Hafner, K. Goldberg, and P. Abbeel. DayDreamer: World models for physical robot learning. In Proceedings of The 6th Conference on Robot Learning, volume 205 of Proceedings of Machine Learning Research, pages 2226–2240. PMLR, 2023. URL https://proceedings.mlr.press/v205/wu23c.html.</li>
<li id="ref-21">J. Xu, V. Makoviychuk, Y. Narang, F. Ramos, W. Matusik, A. Garg, and M. Macklin. Accelerated policy learning with parallel differentiable simulation. In International Conference on Learning Representations, 2022. URL https://openreview.net/forum?id=ZSKRQMvttc.</li>
<li id="ref-22">Y. Song, S. Kim, and D. Scaramuzza. Learning quadruped locomotion using differentiable simulation. In Proceedings of The 8th Conference on Robot Learning, volume 270 of Proceedings of Machine Learning Research, pages 258–271. PMLR, 2025. URL https: //proceedings.mlr.press/v270/song25a.html.</li>
<li id="ref-23">J. Amigo, R. Khorrambakht, E. Chane-Sane, N. Mansard, and L. Righetti. First order modelbased RL through decoupled backpropagation. In Proceedings of The 9th Conference on Robot Learning, volume 305 of Proceedings of Machine Learning Research, pages 5234– 5255. PMLR, 2025. URL https://proceedings.mlr.press/v305/amigo25a.html.</li>
<li id="ref-24">C. Li, A. Krause, and M. Hutter. Robotic world model: A neural network simulator for robust policy optimization in robotics. arXiv preprint arXiv:2501.10100, 2025. URL https://arxiv.org/abs/2501.10100. Presented at the NeurIPS 2025 Workshop on Embodied World Models for Decision Making.</li>
<li id="ref-25">C. Li, A. Krause, and M. Hutter. Uncertainty-aware robotic world model makes offline modelbased reinforcement learning work on real robots. arXiv preprint arXiv:2504.16680, 2025. URL https://arxiv.org/abs/2504.16680. Presented at the 2nd Workshop on World Models at ICLR 2026.</li>
<li id="ref-26">I. Clavera, V. Fu, and P. Abbeel. Model-augmented actor-critic: Backpropagating through paths. In International Conference on Learning Representations, 2020. URL https://openreview.net/forum?id=Skln2A4YDB.</li>
<li id="ref-27">I. Georgiev, V. Giridhar, N. Hansen, and A. Garg. PWM: Policy learning with multi-task world models. In International Conference on Learning Representations, volume 2025, pages 13737–13757, 2025. URL https://proceedings.iclr.cc/paper_files/paper/2025/hash/240ea1741b205ea295721d55184ac43b-Abstract-Conference.html.</li>
<li id="ref-28">R. S. Sutton. Dyna, an integrated architecture for learning, planning, and reacting. ACM SIGART Bulletin, 2(4):160–163, 1991. doi:10.1145/122344.122377.</li>
<li id="ref-29">M. Janner, J. Fu, M. Zhang, and S. Levine. When to trust your model: Model-based policy optimization. In Advances in Neural Information Processing Systems, volume 32, 2019. URL https://papers.nips.cc/paper_files/paper/2019/hash/5faf461eff3099671ad63c6f3f094f7f-Abstract.html.</li>
<li id="ref-30">J. Schulman, P. Moritz, S. Levine, M. I. Jordan, and P. Abbeel. High-dimensional continuous control using generalized advantage estimation. In International Conference on Learning Representations, 2016. URL https://arxiv.org/abs/1506.02438.</li>
<li id="ref-31">J. Ren, C. Yu, S. Chen, X. Ma, L. Pan, and Z. Liu. DiffMimic: Efficient motion mimicking with differentiable physics. In International Conference on Learning Representations, 2023. URL https://arxiv.org/abs/2304.03274.</li>
<li id="ref-32">Google DeepMind and NVIDIA. MuJoCo Warp, 2025. URL https://github.com/google-deepmind/mujoco_warp.</li>
<li id="ref-33">E. Todorov, T. Erez, and Y. Tassa. MuJoCo: A physics engine for model-based control. In IEEE/RSJ International Conference on Intelligent Robots and Systems, pages 5026–5033, 2012.</li>
<li id="ref-34">Bones Studio. BONES-SEED: Skeletal everyday embodiment dataset, 2026. URL https: //huggingface.co/datasets/bones-studio/seed.</li>
<li id="ref-35">F. G. Harvey, M. Yurick, D. Nowrouzezahrai, and C. Pal. Robust motion in-betweening. ACM Transactions on Graphics (Proceedings of ACM SIGGRAPH), 39(4):60:1–60:12, 2020. doi:10.1145/3386569.3392480.</li>
</ol>

<h2 id="appendix-a">A　具体设定：观测、动作、奖励与仿真上下文</h2>

本附录给出 §3.1 中部分可观测马尔可夫决策过程（POMDP）各共享空间的具体设定。动作跟踪接口沿用 BeyondMimic [3] 的建模方式，改动之处在下文说明。

**观测。** 本体感知观测 $o_t$ 包括相对于默认姿态的关节位置 $q-q^0$、关节速度 $\dot q$、惯性测量单元（IMU）测得的基座角速度、投影到基座坐标系中的重力方向，以及上一步动作 $a_{t-1}$（表 A.1）。策略接收最近 10 帧观测。

**表 A.1　本体感知观测 $o_t$。** 噪声列给出了各维度的传感器噪声 $\eta_t\sim\rho_\eta$。

| 观测项 | 维数 | 噪声 $\eta_t$ | 单位 |
|---|---:|---|---|
| 关节位置 $q-q^0$ | 29 | $\mathcal U[-0.01,0.01]$ | rad |
| 关节速度 $\dot q$ | 29 | $\mathcal U[-0.5,0.5]$ | rad/s |
| 基座角速度（IMU） | 3 | $\mathcal U[-0.2,0.2]$ | rad/s |
| 投影重力方向 | 3 | $\mathcal U[-0.05,0.05]$ | — |
| 上一步动作 $a_{t-1}$ | 29 | — | — |

**目标。** 对动作跟踪接口，目标 $g_t$ 取自参考动作。与 BeyondMimic [3] 不同，我们让编码器以未来 $K=10$ 帧参考序列为输入，而非仅以单帧为目标。其他目标接口则用相应的指令表征替代 $g_t$，例如目标速度指令（附录 B）。

**动作。** 动作 $a_t$ 映射为以默认姿态 $q^0$ 为基准的关节设定值：

$$q^{\mathrm{sp}}=\alpha a_t+q^0.$$

与 BeyondMimic 一样，由于 PD 控制器的增益较低，该设定值更像是间接调节关节力矩的变量，而不是要求关节精确到达的位置。

**奖励。** 我们采用 BeyondMimic 的动作跟踪奖励（表 A.2），但移除了自碰撞惩罚。该项原本用于防止随机策略钻奖励函数的空子：如果参考动作要求两个身体部件彼此靠近但不接触，策略却让它们相互抵住，就可以抑制动作噪声带来的运动波动，从而提高速度跟踪奖励。我们的策略在想象轨迹中是确定性的（§3.3），这种做法不再带来收益，因此无需该惩罚项。此外，关节限位惩罚的权重从 $-10$ 调整为 $-2$。

**表 A.2　动作跟踪接口的奖励。** 沿用 BeyondMimic [3]，但移除了自碰撞惩罚，并将关节限位项的权重从 $-10$ 调整为 $-2$（§3.3）。$\mathcal T$ 为纳入跟踪的身体部件集合，$\mathrm{des}$ 表示期望值。

| 奖励项 | 公式 | 权重 |
|---|---|---:|
| **任务项（动作跟踪）** | | |
| 身体部件位置 | $\exp\!\left[-\frac{1}{\lvert\mathcal T\rvert}\sum_{b\in\mathcal T}\lVert p_b^{\mathrm{des}}-p_b\rVert^2/0.3^2\right]$ | 1.0 |
| 身体部件朝向 | $\exp\!\left[-\frac{1}{\lvert\mathcal T\rvert}\sum_{b\in\mathcal T}\lVert\log(R_b^{\mathrm{des}}R_b^\top)\rVert^2/0.4^2\right]$ | 1.0 |
| 身体部件线速度 | $\exp\!\left[-\frac{1}{\lvert\mathcal T\rvert}\sum_{b\in\mathcal T}\lVert v_b^{\mathrm{des}}-v_b\rVert^2/1.0^2\right]$ | 1.0 |
| 身体部件角速度 | $\exp\!\left[-\frac{1}{\lvert\mathcal T\rvert}\sum_{b\in\mathcal T}\lVert\omega_b^{\mathrm{des}}-\omega_b\rVert^2/3.14^2\right]$ | 1.0 |
| 根部位置 | $\exp\!\left[-\lVert p_{\mathrm{root}}^{\mathrm{des}}-p_{\mathrm{root}}\rVert^2/0.3^2\right]$ | 0.5 |
| 根部朝向 | $\exp\!\left[-\lVert\log(R_{\mathrm{root}}^{\mathrm{des}}R_{\mathrm{root}}^\top)\rVert^2/0.4^2\right]$ | 0.5 |
| **正则项** | | |
| 动作平滑性 | $\lVert a_t-a_{t-1}\rVert^2$ | −0.1 |
| 关节限位 | $\sum_j[\max(0,q_j-q_j^{\max})+\max(0,q_j^{\min}-q_j)]$ | −2 |



**终止条件。** 根部相对于参考动作的高度误差或倾斜误差超过阈值时，回合终止，即 $\lvert e_{p,z}\rvert>0.25\,\mathrm m$ 或 $e_{\mathrm{tilt}}>0.8$。倾斜误差 $e_{\mathrm{tilt}}$ 指重力方向分别在参考根部坐标系和机器人根部（骨盆）坐标系中表示时，两者 $z$ 分量之差的绝对值。当参考姿态直立时，机器人倾斜约 $78^\circ$ 后，该误差达到 0.8。与 BeyondMimic 不同，我们不因末端执行器偏离参考而终止回合。

**仿真上下文与域随机化。** 每个回合的仿真上下文 $\xi$ 汇集了输入世界模型的域随机化参数（§3.2），详见表 A.3。我们不采用 BeyondMimic 的根部速度扰动：这种推扰会使状态发生突变，而确定性的世界模型无法刻画这种突变。实验表明，仅对物理参数进行随机化便足以实现实机迁移。

**表 A.3　构成仿真上下文 $\xi$ 的域随机化参数。** 沿用 BeyondMimic [3]，但移除了根部速度扰动。$\mathcal U$ 表示均匀分布。

| 域随机化参数 | 采样分布 |
|---|---|
| 摩擦系数 | $\mu\sim\mathcal U[0.3,1.2]$ |
| 关节标定偏差（rad） | $\Delta q_j^0\sim\mathcal U[-0.01,0.01]$ |
| 躯干质心偏移（m） | $\Delta x\sim\mathcal U[-0.025,0.025]$；$\Delta y\sim\mathcal U[-0.05,0.05]$；$\Delta z\sim\mathcal U[-0.05,0.05]$ |

<h2 id="appendix-b">B　多目标接口的联合训练</h2>

在 §3 中，目标 $g_t$ 取自完整的参考动作。下游目标接口只指定动作的一部分，或采用其他形式给出目标。由于机器人机体的物理规律相同，同一个动力学模型可以用来训练多个目标接口。我们为每个接口建立一个 POMDP $\mathcal M_i$（例如完整参考动作目标、速度指令、末端执行器位姿或 SMPL 身体姿态目标）。每个接口有自己的目标空间 $\mathcal G_i$、奖励 $r_i$、终止条件 $d_i$ 和评论家 $V_{\psi_i}$。单个策略网络包含各接口专用的目标编码器 $\mathrm{enc}_{\theta,i}$ 和一个共享解码器 $\mathrm{dec}_\theta$：

$$
z=\mathrm{enc}_{\theta,i}(g)\in\mathcal Z,\qquad a=\mathrm{dec}_\theta(z,o),\qquad g\in\mathcal G_i.\tag{A.1}
$$

训练优化的是跨接口的总体目标 $\max_\theta\mathbb E_{i\sim p(\mathcal I)}[\hat J_i(\theta)]$，其中 $p(\mathcal I)$ 是目标接口集合 $\mathcal I$ 上的采样分布。因此，各接口 $i$ 对应的策略为 $a=\pi_i(o,g):=\mathrm{dec}_\theta(\mathrm{enc}_{\theta,i}(g),o)$。速度编码器还接收从观测历史中提取的特征（表 A.4）。各接口的 $\hat J_i$ 均采用式（2），但以 $\pi_i$ 代替 $\pi_\theta$，并使用 $\mathcal M_i$ 的奖励、终止条件及评论家 $V_{\psi_i}$。所有接口均通过同一个动力学模型 $f_\omega$ 进行训练，无需为各接口分别训练模型。

下游接口采用蒸馏还是强化学习，取决于它所用的奖励。**蒸馏**采用动作跟踪奖励（§3.3），指令取自参考动作；奖励梯度引导接口学会仅凭该指令复现参考动作。**强化学习**则直接通过世界模型优化接口自身的任务奖励，例如速度跟踪奖励。

在下游接口生成的想象轨迹上，回报梯度穿过共享解码器传到该接口的编码器，但不更新解码器权重；解码器仍由动作跟踪目标训练。§4.5 中采用强化学习训练的速度编码器，还在使用参考指令的轨迹上加入潜在表征对齐损失，使其输出接近动作编码器在同一步的潜在表征（附录 G）。

<h2 id="appendix-c">C　网络架构</h2>

表 A.4 列出了 §3.2 中用于世界模型的动力学网络，以及附录 B 中的策略和评论家网络。

**表 A.4　世界模型、策略与评论家的网络结构。** MLP 为多层感知机，括号中依次给出隐藏层宽度。潜在表征 $z$ 为 32 维，并通过 $\tanh$ 限制其取值范围。

| 网络 | 输入 | 输出 | 架构 |
|---|---|---|---|
| 动力学网络 $f_\omega$ | $\hat s_t,a_t,\xi$ | $\hat s_{t+1}$ | MLP（2048, 2048, 2048） |
| 动作编码器 $\mathrm{enc}_{\theta,\mathrm{motion}}$ | 未来 $K=10$ 帧参考动作 | $z$ | MLP（2048, 1024, 512, 256） |
| 速度编码器 $\mathrm{enc}_{\theta,\mathrm{vel}}$（附录 G） | 归一化指令 $(v_x,v_y,\omega_z)$、最近 10 帧观测 $o$ 的特征 | $z$ | MLP（256, 256） |
| 共享解码器 $\mathrm{dec}_\theta$ | $z$、最近 10 帧观测 $o$ | $a_t$ | MLP（2048, 1024, 512, 256） |
| 评论家 $V_{\psi_i}$ | $\hat s_t,g_t,\xi$ | 标量 | MLP（256, 128）；每个接口一个 |

<h2 id="appendix-d">D　训练循环与超参数</h2>

### D.1　算法

算法 A.1 概括了 §3.1 中的 SuperMimic 训练循环。三个阶段与图 2 的三个子图一一对应。

**算法 A.1　SuperMimic 训练。** 每次迭代都更新 $\omega$ 和 $\theta$；在策略反向传播时，固定世界模型的参数 $\omega$。对于下游接口，$\hat J_i$ 只更新对应编码器 $\mathrm{enc}_{\theta,i}$。

**所需组件：** 世界模型 $f_\omega$、跨接口 $\{\mathcal M_i\}_{i\in\mathcal I}$ 共享的策略 $\pi_\theta$、经验回放缓冲区 $\mathcal B$。

1. 对每次迭代，执行以下步骤。
2. **采集数据。** 在仿真器中运行加入动作噪声的策略 $\pi_\theta$，把采集的状态转移写入 $\mathcal B$，替换最旧的数据。
3. 回合重置时，通过基于回报的采样机制选择起点（见本节下文）。
4. **拟合世界模型。** 从 $\mathcal B$ 采样一个已记录的 $k$ 步窗口，以记录的动作为输入，用 $f_\omega$ 自回归向前推演，并更新 $\omega\leftarrow\omega-\alpha_\omega\nabla_\omega\mathcal L_{\mathrm{WM}}$（式 1）。
5. **改进策略。** 按 $i\sim p(\mathcal I)$ 采样接口，并从 $\mathcal B$ 采样起始状态。
6. 通过固定的 $f_\omega$，让当前策略在模型中推演 $H$ 步：
   $$\hat s_{t+1}=f_\omega\!\left(\hat s_t,\pi_i(\widehat{\bar o}_t+\eta_t,g_t),\xi\right).$$
7. 执行 $\theta\leftarrow\theta+\alpha_\theta\nabla_\theta\hat J_i$，其中使用式（2）、通过 $f_\omega$ 得到的解析梯度，以及该接口的评论家 $V_{\psi_i}$。
8. 用想象轨迹的广义优势估计（GAE）目标拟合评论家 $V_{\psi_i}$（式 3）。
9. 结束本轮迭代。

**基于回报的重置采样。** 仿真回合重置到动作库中的某个时间点，并优先选择当前策略回报较低的位置。动作时间轴按 1 秒划分为多个区间。每个区间 $b$ 维护一个从该区间出发所获折扣回报的运行估计 $G_b$，并根据策略自身生成的轨迹更新。重置采样混合三种分布：50% 在所有区间中均匀采样；40% 按 $\operatorname{softmax}_b(-25G_b/G_{\max})$ 采样，其中 $G_{\max}$ 是可达到的最大折扣回报；10% 按各区间过去的 softmax 权重成比例采样，使已经学会的困难动作仍能得到一定练习。

<h3 id="hyperparameters">D.2　超参数</h3>

表 A.5 列出了超参数。单 GPU 与双 GPU 设置不同时，表中分别给出表 A.8 两次训练所用的取值。

**表 A.5　SuperMimic 超参数。**

| 模块 | Hyperparameter | 符号 | 取值 |
|---|---|---|---|
| World model | Window length（拟合窗口） | $k$ | 8 |
| | Optimizer | — | Adam |
| | Learning rate | $\alpha_\omega$ | 1 块 GPU：$2\times10^{-4}$；2 块 GPU：$\sqrt{2}\times2\times10^{-4}$ |
| | Batch size | — | 每次更新用 10 批，每批 2,048 个窗口 |
| | Gradient clipping | — | global norm 1.0 |
| Imagination and policy | Imagination horizon（想象时域） | $H$ | 32 |
| | Optimizer | — | Adam，$\beta=(0.9,0.95)$ |
| | Learning rate | $\alpha_\theta$ | 同 $\alpha_\omega$ |
| | Batch size | — | 每次更新用 4,096 条 imagined rollouts |
| | Gradient clipping | — | global norm 1.0，再逐元素裁剪至 0.1 |
| | Discount（折扣因子） | $\gamma$ | 0.99 |
| | Sensor noise | $\eta_t\sim\rho_\eta$ | 见表 A.1 |
| Critic | GAE parameter | $\lambda$ | 0.95 |
| | Optimizer | — | Adam |
| | Learning rate | — | 同 $\alpha_\omega$ |
| | Gradient clipping | — | global norm 1.0 |
| | Critic epochs per update | — | 5 epochs，每轮 4 个打乱后划分的 minibatches |
| Data collection | Simulator environments per GPU | — | 4,096 |
| | Action noise | $\epsilon_t\sim\rho_\epsilon$ | 各动作维度服从 $\mathcal N(0,0.1^2)$ |
| | Replay-buffer size | — | 每个环境 1,000 步 |
| Schedule | Update-to-data ratio | — | 0.4 |
| | Policy updates per world-model update | — | 1 |
| | Learning-rate schedule | — | 在 250,000 次迭代内按 cosine decay 降至初始值的 0.03 倍，之后保持不变 |
| | Training length | — | 320,000 次迭代 |
| | Multi-GPU training | — | data parallel；在各 GPU 间对梯度取平均 |

<h2 id="appendix-e">E　动作数据筛选</h2>

我们使用公开发布的、已重定向到 G1 的 BONES-SEED 动作集 [34] 进行训练。原始数据包含 142,220 个片段，但其中许多涉及机器人无法使用的地形或物体（楼梯、箱子、梯子、椅子），另一些则存在重定向误差，导致无需外部支撑的人形机器人无法在平地上执行。我们分两轮筛选，最终保留 129,514 个片段（表 A.7）。

**按名称筛选。** 每个片段以所含动作为名。若名称中含有指向机器人无法使用的地形或物体、或表示与其接触的词语，则移除该片段。例如：楼梯、梯子、箱子、椅子、坐下、攀爬、从 50 cm 高处跳下、越过围栏向外看。该步骤改编自 SONIC 公开数据处理代码中的关键词表 [1]，并补充了若干遗漏词条，共移除 12,553 个片段。

**可行性筛选。** 按名称筛选可能漏掉名称未反映实际问题的片段，例如一套连续动作中包含走上箱子的部分。我们对每段动作执行 MuJoCo 正向运动学，根据身体连杆和足部几何体的轨迹筛查。令地面为 $z=0$，$z_{\min}(t)=\min_b z_b(t)$ 为时刻 $t$ 最低身体连杆的高度。筛查条件如下：

- **存在抬高的支撑面。** $z_{\min}$ 持续至少 0.6 秒高于 0.20 m，例如站在箱子上或爬上箱子。
- **穿透地面。** $z_{\min}$ 曾低于 $-0.12$ m，或在片段超过 80% 的时长内低于 $-0.08$ m，例如重定向错误使腿部穿入地面。
- **双脚悬空。** 双脚连续至少 0.5 秒距地面超过 0.02 m，同时骨盆保持直立、处于站立高度，且身体近乎静止。足地距离使用 MuJoCo 的 `mj_geomDistance`，计算足部碰撞几何体到地面平面的精确距离，而不是用连杆原点的位置近似。无论是低平台、重定向导致的悬空，还是缓慢抬升，不借助外部支撑的人形机器人都无法在平地上静止站立而使双脚同时离地；近乎静止这一条件排除了正常的腾空跳跃。正常站立时，测得的足地距离为 $-0.004\pm0.004$ m，因此 0.02 m 的阈值与正常落地值相差数个标准差。

这一步进一步移除了 153 个片段。所有阈值均依据 50 Hz 下重定向到 G1 的动作数据设定。

**表 A.7　BONES-SEED 在各轮筛选前后的动作片段数。**

| 阶段 | 片段数 |
|---|---:|
| 原始 BONES-SEED（重定向到 G1） | 142,220 |
| 按名称筛选后 | 129,667 |
| 可行性筛选后 | 129,514 |

<h2 id="appendix-f">F　评估</h2>

### F.1　基准测试指标

我们在同一个经筛选的 BONES-SEED 训练集基准上评估 SONIC 和 SuperMimic，共评估 129,514 个动作。对 SONIC，我们评估了其公开发布的检查点和 v1.1 检查点 [1]。每个动作从第一帧开始播放一次，所有策略均使用相同的仿真设置：足部摩擦系数为 1.0，不使用域随机化或观测噪声，且物理仿真是确定性的。各策略分别采用自身的执行器增益和动作缩放系数，并接收按各自训练环境的方式构建的观测。

如果轨迹触发 SuperMimic 的训练终止条件（附录 A），该动作就被判定为失败。SONIC 自身的成功判据与此不同：根部和末端执行器的高度偏差超过 0.25 m 时判为失败，且不考虑朝向误差 [1]。

### F.2　跟踪失败的动作

表 A.8 按动作组统计了跟踪失败的数量。SONIC 在若干组动作上全部失败，包括 44 个翻转、22 个侧滚和同一套舞蹈的 8 个动作；24 个立定跳远动作中有 15 个失败。SONIC 的 v1.1 检查点在 239 个动作上失败，其中包括同一批翻转和舞蹈动作，以及 22 个侧滚中的 19 个。

SuperMimic 在单块 GPU 上训练 3 小时后，失败集中在少数几组高难动作中：表 A.8 的前五组共含 195 个动作，占其 25 次失败中的 14 次。没有任何一个动作组的失败数超过 SONIC。在两块 GPU 上训练 9.8 小时后，SuperMimic 无一失败。图 A.1 展示了失败数随训练过程的变化。这些基准动作都属于两种方法各自的训练动作，因此，失败数衡量的是策略对训练动作的覆盖程度，而非对未见动作的泛化能力。

**表 A.8　经筛选的 BONES-SEED 训练集基准上，各动作组的失败数。** SONIC 指其公开发布的检查点；粗体表示该策略在该组全部动作上均失败。

| 动作组（动作数） | SONIC | SuperMimic：1 块 GPU × 3 小时 | SuperMimic：2 块 GPU × 9.8 小时 |
|---|---:|---:|---:|
| 侧滚（22） | **22** | 2 | 0 |
| 翻转：360°、180°、90°（44） | **44** | 1 | 0 |
| “fire-in-the-hole”转身（20） | 3 | 3 | 0 |
| 双腿交叉（10） | 9 | 0 | 0 |
| 躺下、休息与起身（99） | 28 | 8 | 0 |
| 立定跳远（24） | 15 | 0 | 0 |
| 一套舞蹈动作（8） | **8** | 0 | 0 |
| 其他所有动作（129,287） | 50 | 11 | 0 |
| **合计（129,514）** | 179 | 25 | 0 |

![A.1](files/figures/original-a1.webp)

**图 A.1　训练期间在经筛选的 BONES-SEED 训练集基准上的动作失败数。** 对图 3(a) 中的训练，每隔 4,000 次迭代评估一次检查点。SONIC 使用其公开发布的检查点。横轴为实际经过时间（小时），纵轴为失败动作数；图中对比单块 H100 与两块 H100 的 SuperMimic 训练曲线，SONIC 的基准值为 179。

### F.3　实验方案

**图 3。** SuperMimic 在经筛选的 BONES-SEED 数据集上训练（附录 E）。图 3(b, c) 的数据集时长扫描采用 1、7、40 和 264 小时的子集。

<h2 id="appendix-g">G　速度指令任务</h2>

### G.1　训练设置

§4.5 中的速度编码器将速度指令 $(v_x,v_y,\omega_z)$ 和最近 10 帧观测 $o$ 提取出的特征，映射到共享潜在空间。

两个速度编码器各自在独立实验中从头训练，均与动作跟踪接口同步训练 100,000 次迭代。两次训练均使用从 LAFAN1 与 BONES-SEED 筛选出来的步行和跑步动作库。4,096 个仿真环境中的一半以及每批想象轨迹中的一半，均使用速度接口，因此 $p(\mathcal I)$ 是均匀分布。不同于算法 A.1 每次更新仅采样一个接口的写法，这里的每个想象批次都混合了两种接口。

**指令。** 指令 $g_t=(v_x,v_y,\omega_z)$ 由两个部分组成：航向坐标系下的目标根部平面线速度，以及世界坐标系下的目标偏航角速度。参考指令取自参考动作：在参考动作自身的航向坐标系下，以当前帧为中心对 25 帧的参考根部速度求平均。

对强化学习编码器，每个环境在回合重置时以及此后每 250 个控制步（5 秒）重新选择指令来源：以 0.5 的概率在每一步从参考片段读取指令；否则，从以下范围均匀采样一条指令并保持不变：

$$v_x\in[-1.5,2]\,\mathrm{m/s},\qquad v_y\in[-1.32,1.32]\,\mathrm{m/s},\qquad \omega_z\in[-3.35,3.35]\,\mathrm{rad/s}.$$

在随机指令分支中，以 0.1 的概率把指令置零，即发出站立指令。

**编码器。** 在采用参考指令的轨迹上，使用权重为 0.1 的均方误差损失，使速度编码器的潜在表征接近同一步动作编码器的潜在表征。梯度不回传到动作编码器输出的潜在表征。

**轨迹生成、奖励与终止。** 各接口的想象轨迹，从各自在仿真环境中采集并记录的状态出发。强化学习编码器的速度轨迹使用速度跟踪奖励，并且只在摔倒时终止（表 A.6）；蒸馏基线使用附录 A 的动作跟踪奖励与终止条件。

**表 A.6　用于训练强化学习速度编码器的速度跟踪奖励与终止条件。**

| 奖励项或终止条件 | 公式 | 权重 |
|---|---|---:|
| **任务项（速度跟踪）** | | |
| 线速度 | $\exp\!\left[-\lVert v_{xy}-v_{xy}^{\mathrm{cmd}}\rVert^2/0.5^2\right]$ | 2.0 |
| 偏航角速度 | $\exp\!\left[-(\omega_z-\omega_z^{\mathrm{cmd}})^2/0.5\right]$ | 2.0 |
| **正则项** | | |
| 动作平滑性 | $\lVert a_t-a_{t-1}\rVert^2$ | −0.3 |
| 关节限位 | $\sum_j[\max(0,q_j-q_j^{\max})+\max(0,q_j^{\min}-q_j)]$ | −2 |
| 躯干侧倾 | $\sin^2\phi_{\mathrm{torso}}$ | −4 |
| 躯干横滚与俯仰角速度 | $\omega_{\mathrm{roll}}^2+\omega_{\mathrm{pitch}}^2$ | −0.05 |
| **终止（摔倒）** | $h_{\mathrm{root}}<0.35\,\mathrm m$ 或 $1+u_z>0.7$ | — |

$v_{xy}$ 为航向坐标系下的根部平面速度，$\omega_z$ 为世界坐标系下的偏航角速度，$(v_{xy}^{\mathrm{cmd}},\omega_z^{\mathrm{cmd}})$ 为指令。$\phi_{\mathrm{torso}}$ 为躯干 $z$ 轴的侧倾角（前倾不受惩罚）；$\omega_{\mathrm{roll}}$ 和 $\omega_{\mathrm{pitch}}$ 分别为躯干横滚与俯仰角速度，这三者均在航向坐标系下表示。$h_{\mathrm{root}}$ 为根部高度，$u_z$ 为单位重力方向在根部坐标系中的 $z$ 分量。因此，机器人直立时 $1+u_z=0$，完全倒置时 $1+u_z=2$，倾斜约 $73^\circ$ 时触发终止条件。本表和表 A.2 中的每一项奖励均乘以控制周期 $\Delta t=0.02\,\mathrm s$。

### G.2　阶跃响应测试

**实验方案。** 策略从站立状态开始，接收一条保持 5 秒不变的指令；每条指令测试 4 次。相对稳态误差定义为：取最后 2 秒内的速度误差向量的平均值，再用其范数除以指令向量的范数。根部平面速度在航向坐标系下测量。每条指令的最终误差取未摔倒试验的中位数。

672 项阶跃响应测试分布在三个平面上，每个平面为 $15\times15$ 的网格，覆盖上述均匀采样的指令范围，并去掉站立指令。在图 7 中，超过 0.9 的误差按 0.9 绘制；若某个策略在同一条指令的 4 次试验中均摔倒，也按这个上限绘制。

**结果。** 在 672 项阶跃响应测试中，强化学习编码器在 650 项上的误差更低，蒸馏编码器则在 15 项上误差更低。两者的相对误差中位数分别为 0.16 和 0.49。蒸馏编码器在 7 条指令的所有试验中均出现摔倒。这些指令都要求在平移的同时转向，且转向角速度的幅值至少为 $2.8\,\mathrm{rad/s}$；动作库几乎不含这一工况的数据。每种策略仅使用一个训练随机种子。

<h2 id="qa">阅读问答</h2>

<details class="review-details qa-item"><summary><strong>仿真器记录的「状态转移」具体是什么？</strong></summary>

一条记录描述一次控制的前因后果：机器人当前的状态、仿真器实际收到的动作，以及执行后的状态。以关节指令为例，仿真器先读当前关节角度和速度，再执行指令，最后记录新的身体状态。论文训练世界模型时，用的是**加过探索噪声且实际执行的动作**。否则，同一个输入就可能对应不同的结果，模型会把可解释的动作变化当作误差。见 [§3.1](#loop)。

</details>

<details class="review-details qa-item"><summary><strong>世界模型和动力学模型有什么区别？为什么不直接用仿真器？</strong></summary>

SuperMimic 的世界模型以动力学网络为核心：输入当前状态、动作和仿真参数，预测下一状态。完整模型也提供观测、奖励和终止信号，供策略把预测接成一段训练轨迹。它从**仿真日志**学习。原仿真器可以照常处理接触，但它不必告诉系统「关节指令变化一点，回报会变多少」。SuperMimic 对学习到的代理模型求导，PPO 则用采样动作及其优势估计策略梯度。见 [§3.2](#model) 和 [§3.3](#policy)。

</details>

<details class="review-details qa-item"><summary><strong>世界模型冻结之后，图 2 第三步怎么更新策略？</strong></summary>

冻结的是世界模型的**权重**，计算仍留在反传路径上。比如某一步的关节动作使下一步的机器人姿态发生变化，后面的跟踪奖励随之变化，梯度就能沿着「后续奖励 → 预测状态 → 当前动作 → 策略参数」传回去。策略更新结束后，下一轮采样仍可用新数据拟合世界模型。把模型输出从计算图中断开会丢掉这条跨步梯度。见 [§3.3](#policy)。

</details>

<details class="review-details qa-item"><summary><strong>终止标记 d 和存活权重 c 怎么算？</strong></summary>

原始仿真器的终止标签是 0 或 1；世界模型预测的终止概率可以是小数。假设最初权重为 1，第一步转移的预测终止概率为 0.2，则下一步开始时剩下 0.8；第二步终止概率为 0.1，再下一步的权重就是 0.8 × 0.9 = 0.72。奖励按步加权，第一步奖励用起始权重 1。用概率代替硬停止后，提前终止对后续回报的影响也可以参加反传。见 [§3.1](#loop)。

</details>

<details class="review-details qa-item"><summary><strong>速度接口蒸馏了什么？原来的跟踪器为什么不能直接接速度指令？</strong></summary>

动作跟踪器的目标输入是未来的参考动作；一句「向前走 1 m/s」没有指定脚该踏在哪。蒸馏基线从参考动作提取速度指令，让速度编码器学习把这类短指令转换成共享解码器能用的潜变量，训练信号是参考动作跟踪奖励。论文的 RL 版本直接用速度跟踪奖励训练；只要能达到指令速度，就可以采用与参考不同的动作。速度接口更新时，梯度经过共享解码器，但不改它的权重。见 [附录 B](#appendix-b)。

</details>

<details class="review-details qa-item"><summary><strong>50 Hz、4 个物理子步，以及 8 步和 32 步，各在数什么？</strong></summary>

策略每 20 ms 输出一次新动作，这叫一个**控制步**。MuJoCo Warp 在这 20 ms 内以同一指令执行四个 5 ms 的**物理子步**。论文的世界模型按控制步预测：连续 8 步（160 ms）用于拟合模型，连续想象 32 步（640 ms）用于更新策略。32 步之后的回报由 Critic 估计。见 [表 A.5](#hyperparameters) 和 [图 5 所在的实验节](#evidence)。

</details>

<details class="review-details qa-item"><summary><strong>图 7 的坐标、圆环大小、颜色和背景分别表示什么？</strong></summary>

三个面板每次固定一个速度指令分量为零，坐标轴是剩下两个**目标**分量：前向速度、横向速度或偏航角速度。一个圆环代表一条指令。外盘面积对应两种策略中较大的相对稳态误差，内孔面积对应较小的误差；圆环颜色标出哪种策略误差较低，并另标蒸馏策略摔倒的点。背景深浅表示该速度区间在参考动作数据中有多少秒，和圆环编码的误差分开读。见 [图 7](#evidence) 和 [附录 G](#appendix-g)。

</details>

<details class="review-details qa-item"><summary><strong>为什么关节速度是 29 维？从零搭网络时先定什么？</strong></summary>

论文用的是 Unitree G1 的 29 个可控关节轴，每轴一个角速度。按该配置分组，双腿各 6 轴，腰部 3 轴，双臂各 7 轴。表 A.1 给出维数；具体索引顺序应从实际模型的关节定义核对。从零搭建时，先按部署时能获取的观测与要发出的关节指令确定策略接口；仿真器特有的状态和随机参数留给动力学网络与 Critic。表 A.4 的隐藏层宽度可以作为对照。一个最小验证是先让策略跟踪少量参考动作，再检查世界模型预测和策略更新能否在原仿真器里降低跟踪误差。见 [附录 A](#appendix-a) 和 [附录 C](#appendix-c)。

</details>
