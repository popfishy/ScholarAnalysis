# GCBF+

<div class="review-route"><strong>复读入口</strong><ol><li><a href="#problem">问题表述</a>：明确智能体能观测到什么，以及论文如何定义碰撞。</li><li><a href="#certificate">GCBF 与安全定理</a>：读清局部邻域、障碍函数条件，以及保证安全所依赖的假设。理论定理与神经网络的实验结果分开读。</li><li><a href="#gnn">图神经网络</a> → <a href="#loss">损失函数</a> → <a href="#labels">数据采集与标注</a>：先看 GNN 如何汇总邻居信息，再看候选安全证书、分布式策略和 CBF-QP 的训练关系。</li><li>需要查结果时，展开<a href="#results">数值实验</a>或<a href="#hardware">硬件实验</a>；需要核对定理时，展开<a href="#appendix-b">附录 B</a>。</li></ol></div>

<h2 id="abstract">摘要</h2>

如何对大规模多智能体系统（MAS）实施兼具分布式、可扩展性和安全性的控制，是一个具有挑战性的问题。本文面向存在障碍物的大尺度环境，设计了一套分布式多智能体安全控制框架，使大量智能体只凭局部信息就能安全地到达各自的目标位置。我们引入一类新的安全证书，称为**图控制障碍函数**（GCBF）。它以成熟的控制障碍函数（CBF）理论为基础来保证安全，并借助图结构，使多智能体分布式控制能够扩展到更大的规模，也能泛化到不同环境。我们建立了一套新的理论框架，证明单个 GCBF 即可为任意规模的多智能体系统提供安全保证。

我们提出了新的训练框架 GCBF+，以图神经网络（GNN）参数化候选 GCBF 和分布式控制策略。该框架采用分布式架构，在实际机器人应用中可直接使用激光雷达（LiDAR）点云，而不必获取实际状态信息。我们通过多项无人机集群实物实验验证了所提方法的有效性，任务涵盖无碰撞地交换位置和在移动目标上对接。此外，我们还开展了大量数值实验，逐步增加智能体数量、密度以及障碍物数量。实验结果表明，在智能体具有非线性动力学（如 Crazyflie 无人机）的复杂环境中，对于最多 256 个智能体的相对小规模系统，GCBF+ 相比表现最好的人工设计 CBF 方法，性能最多高出 20%；对于包含 1,024 个智能体的系统，相比领先的强化学习（RL）方法，性能最多高出 40%。此外，所提方法不必牺牲目标到达表现来换取高安全率，而这种取舍在基于强化学习的方法中很常见。

<h2 id="intro">I. 引言</h2>

### A. 研究背景

多智能体系统（MAS）能够将复杂问题分解成较小的任务来求解，因此受到计算机科学、机器人学等不同领域研究者的广泛关注 [1]。多智能体系统的应用包括但不限于仓储作业 [2], [3]、自动驾驶 [4], [5], [6], [7]，以及在密林中执行搜救任务时无人机集群的协同导航 [8], [9]。有关多智能体系统应用的综述，参见 [10]。对于这些安全关键型系统，控制器不仅要保证智能体之间不发生碰撞、能够避开障碍物，还必须能扩展到大规模多智能体问题。

常见的多智能体运动规划方法包括求解混合整数线性规划（MILP）以计算智能体的安全路径 [11], [12]，以及快速扩展随机树（RRT）等基于采样的规划方法 [13]。然而，这些集中式方法需要使用整个多智能体系统的状态信息，因而难以扩展到大规模系统。近期工作 [14] 通过分布式轨迹优化实现了可扩展的多智能体控制，但这种方法无法处理不断变化的邻域和环境，限制了其适用范围。

<figure class="paper-figure"><img src="files/figures/original-1.webp" alt="Figure 1" loading="lazy"></figure>

**图 1：使用 GCBF 让 8 架 Crazyflie 交换位置。** 我们针对 Crazyflie 实物平台上的八智能体换位任务，学习了一个去中心化的图控制障碍函数（GCBF）。图中可视化的是蓝色智能体的 GCBF，并以灰色绘出它与邻居之间的边。学到的 GCBF 可以处理任意图拓扑，因此无须重新训练就能扩展到任意数量的智能体。

近年来，基于学习的多智能体控制方法取得了长足进展；有关基于学习的多智能体系统安全控制方法的详细综述，参见 [15]。多智能体近端策略优化（MAPPO）[16] 等多智能体强化学习（MARL）方法也已用于解决多智能体运动规划问题。然而，对强化学习而言，尤其是在多智能体场景中，安全控制面临的一项主要挑战是：奖励与惩罚的设计彼此冲突，导致实际任务表现与安全要求之间不得不作出取舍 [15]。我们认为，所提框架并不存在类似取舍，因为精心设计的训练损失能够自动兼顾安全要求与性能指标。

在机器人系统中，控制障碍函数（CBF）已成为刻画安全要求的常用工具 [17]。基于 CBF 的二次规划（QP）也广泛用于控制综合，因为对于单智能体或小规模多智能体系统，QP 可以高效求解，满足实时控制综合的需求 [18]。对于多智能体系统，通常按智能体对表述安全要求，为每条成对安全约束指定一个 CBF，再通过近似方法将多条约束合并 [19], [20], [21], [22]。人工设计的 CBF-QP 在单智能体系统 [18] 和简单的小规模多智能体系统 [23] 中表现良好；但对于高度复杂的非线性系统和大规模多智能体系统，合适的 CBF 很难找到。这类方法还面临另一项主要挑战：如何在存在执行器限幅等输入约束时构造 CBF。近年来这一方向取得了一些进展 [24], [25], [26]，也有工作将其扩展到多智能体系统 [27]；不过，正如 [24] 的作者指出的，要找到满足这些条件的函数并不容易。

### B. 本文贡献

为克服上述局限，本文首先针对大规模多智能体系统提出图控制障碍函数（GCBF）的概念，以解决安全性、可扩展性和泛化问题。所提 GCBF 架构允许邻居数量任意并随时间变化，因此适用于大规模多智能体系统。我们证明了 GCBF 的存在能够保证多智能体系统的安全，并利用 GCBF 给出一项新的安全性结果：任意规模的多智能体系统都可获得安全保证。这是首次证明仅用一个障碍函数就能保证任意规模的多智能体系统安全。

随后，我们提出新的训练框架 GCBF+，用于同时学习候选 GCBF 和分布式控制策略。我们采用图神经网络（GNN），以更好地刻画基于距离的智能体间通信所产生的动态拓扑。我们设计了一种新的损失函数，同时考虑安全、目标到达和执行器限幅，从而应对人工设计 CBF-QP 方法的主要局限。此外，所提算法可以使用激光雷达的点云观测来处理现实环境中的障碍物。借助这些设计，该框架能够泛化到多种具有挑战性的场景，包括拥挤环境和训练期间未见过的障碍物环境。

我们在 Crazyflie 无人机集群上开展了多项实物实验，以验证所提框架的实际适用性。实验中，无人机在拥挤且存在移动障碍物的工作空间内安全交换位置，也能在保持安全的同时与移动目标对接。我们还进行了大量数值实验。结果表明，GCBF+ 相比早期版本 GCBFv0 [28]、先进的多智能体强化学习方法 InforMARL [29]，以及 [23] 中人工设计的 CBF-QP 方法，均有所改进。数值实验包含三个二维环境和两个三维环境，涵盖线性和非线性系统。在无障碍环境中，我们用 8 个智能体训练，却用超过 1,000 个智能体测试；在线性情形下，安全率提升约 5%，而在非线性情形下，提升超过 30%。在有障碍环境中，训练时只放置 8 个障碍物，测试时则增加到最多 128 个。实验验证了所提方法在各种二维和三维环境中完成任务的表现优于基线方法。

### C. 与会议版本的区别

本文以介绍 GCBFv0 算法的会议论文 [28] 为基础。新算法 GCBF+ 在以下方面改进了 GCBFv0：

- **算法改进。** 在先前的工作中，所学控制策略只考虑安全约束，并采用基于 CBF 的切换机制，在用于到达目标的标称控制器和保证安全的神经网络控制器之间切换。这在某些情形下会引发不良行为和死锁。此外，当所学控制器无法满足安全要求时，[28] 会使用在线策略修正机制；为了更新策略，智能体必须相互传递控制动作，这增加了计算开销。我们改变了训练损失的定义，使安全要求与目标到达要求不再冲突，从而让训练损失有可能降为零。这样，只需一个控制器即可兼顾安全与目标到达，无须额外进行在线策略修正来提高安全率。
- **执行器限幅。** GCBFv0 的另一项主要局限是没有考虑执行器限幅，因而在真实机器人系统上部署时可能出现不良行为。相比之下，本文方法采用前瞻机制来近似安全控制不变集，使所学控制器能够考虑执行器限幅。该机制使控制器在保持系统安全的同时满足执行器限幅要求。
- **泛化的理论结果。** 虽然 [28] 证明了 GCBF 能够为特定规模的多智能体系统提供安全保证，但并未证明智能体数量改变后，同一个 GCBF 依然能够保证安全。本文将该理论结果加以推广，证明一个 GCBF 可以为任意规模的多智能体系统提供安全证书。这使算法的理论解释更贴近实验结果：实验证实，GCBF+ 虽然只在 8 个智能体上训练，却能够扩展到超过 1,000 个智能体。
- **实物实验。** 我们在 Crazyflie 无人机集群上开展了多项实物实验，展示了所提框架的实用性。
- **新增数值实验。** 相较于会议版本，本文增加了多项数值实验。特别是，我们使用了更贴近实际的系统动力学，例如六自由度的 Crazyflie 无人机动力学，而 [28] 的数值实验只采用了较简单的动力学。此外，我们增加了新的比较基线：来自 [29]、更适合多智能体安全控制的强化学习方法 InforMARL，以及来自 [23] 的集中式和分布式人工设计 CBF 方法。
- **性能提升。** 实验表明，本文新提出的 GCBF+ 算法远优于会议版本中的 GCBFv0。具体而言，在由非线性智能体组成的复杂环境中，GCBFv0 的成功率不足 10%，而 GCBF+ 的成功率超过 55%。在拥挤的二维障碍环境中，GCBFv0 的成功率接近 20%，而 GCBF+ 的成功率超过 95%。

### D. 相关工作

**基于图的方法。** 使用优先级的多智能体路径搜索（MAPF）[30] 和基于冲突的多智能体路径搜索 [31] 等基于图的规划方法，可以在已知环境中为多个智能体规划路径。然而，MAPF 不考虑系统动力学，且计算复杂度使其难以扩展到大规模系统。有障碍环境中的另一类运动规划方法基于速度障碍 [32]。速度障碍用速度空间中的碰撞锥来定义，在较弱的假设下，这类方法能够为大规模系统提供安全保证。然而，现有框架假定智能体服从单积分器或双积分器动力学。文献 [33] 的方法可以扩展到大规模系统，但只考虑离散动作空间，因此不适用于采用更一般的连续输入信号的机器人平台。

**基于集中式 CBF 的方法。** 对于单积分器、双积分器和独轮车等动力学相对简单的系统，可以使用基于距离的 CBF [17]；对于多项式动力学系统，可以用平方和（SoS）方法 [34] 计算 CBF [35]。其核心思想是：CBF 的条件由一组不等式构成，而这些不等式可以等价地转化为判断某个多项式函数是否为平方和。因此，可以通过凸优化计算 CBF [35], [36], [37]。然而，基于平方和的方法会遭遇维数灾难，即计算复杂度随相关多项式的次数呈指数增长 [38]。

**基于分布式 CBF 的方法。** 虽然集中式 CBF 能有效保护小规模多智能体系统，但由于可扩展性较差，难以应用于大规模系统。为解决这一问题，可以采用分布式 CBF [23], [28], [39], [40]。集中式 CBF 使用整个多智能体系统的状态，而分布式 CBF 只使用局部观测以及通过邻居通信取得的信息，从而显著降低了问题的维度。

**学习 CBF。** 人工构造 CBF 较为困难，一种替代办法是使用神经网络（NN）学习 CBF [41]。近年来，已有研究采用机器学习（ML）方法学习复杂系统的 CBF [42], [40], [43], [44], [45], [46]。然而，这些方法在多任务问题中很难同时兼顾安全和任务表现，其中一些也不能扩展到大规模多智能体问题。[40] 提出的多智能体去中心化 CBF（MDCBF）框架使用了面向多智能体系统的神经网络 CBF，但未设计机制来区分受控智能体与静态、动态障碍物等不受控制的对象。如果把所有邻居都当成不合作的障碍物，就可能产生保守行为；如果把障碍物当成合作的受控智能体，则可能发生碰撞。此外，[40] 的近似方法没有考虑变化的图拓扑，可能导致对 CBF 约束的判断出错，进而造成控制失效。

**多智能体强化学习。** 综述 [47] 介绍了多智能体强化学习（MARL）的近期进展和在安全控制设计中的应用（参见 [48], [49], [50]）。另有许多基于 MARL 的研究专注于运动规划 [16], [51], [52], [53], [39], [54]。然而，由于奖励结构的限制，这些方法不能提供安全保证。MARL 的一项主要挑战是设计能够兼顾安全和任务表现的多智能体奖励函数。正如 [55] 所指出的，基于 MARL 的安全多智能体运动规划方法仍处于发展的初期。

**基于 GNN 的方法。** 图神经网络具有置换不变性，已被用于多种多智能体问题 [56], [57], [58], [59], [60], [61]。文献 [56] 提出的控制可容许性模型（CAM）框架采用 GNN 设计多智能体系统的安全控制器。然而，该方法需要从 CAM 指定的集合中采样控制动作，却不能保证该集合非空，因此可能出现可行性问题。[57], [62] 等研究利用 GNN 泛化到未见过的环境，并证实其方法适用于多达一百个智能体的团队。然而，由于没有注意力机制，计算开销会随邻域内智能体数量的增加而增长。受这一计算瓶颈限制，这些方法无法扩展到超大规模问题，例如由 1,000 个智能体组成的团队。

本文其余部分安排如下：第 II 节表述多智能体控制问题；第 III 节介绍作为多智能体系统安全证书的 GCBF；第 IV 节介绍学习 GCBF 和分布式控制策略的框架；第 V 节给出所提方法的实现细节；第 VI 节和第 VII 节分别呈现数值实验和实物实验的结果；第 VIII 节总结全文，讨论框架的局限，并提出未来研究方向。

<h2 id="problem">II. 问题表述</h2>

**符号约定。** 在下文中，$\mathbb R$ 表示实数集，$\mathbb R_+$ 表示非负实数集。我们用 $\|\cdot\|$ 表示欧几里得范数。若连续函数 $\alpha:\mathbb R_+\to\mathbb R_+$ 严格递增且满足 $\alpha(0)=0$，则称其为 $\mathcal K$ 类函数。若它还满足 $\lim_{r\to\infty}\alpha(r)=\infty$，则属于 $\mathcal K_\infty$ 类；若其定义域和值域均为 $\mathbb R$，则属于扩展 $\mathcal K_\infty$ 类。我们用 $[\cdot]_+$ 表示函数 $\max(0,\cdot)$。当上下文足以明确 $t,x$ 时，我们省略这两个自变量。除非另有说明，给定一组向量 $\{x_i\}$（对每个 $i\in\{1,2,\ldots,N\}$，均有 $x_i\in\mathcal X$）及一个指标集 $I$，我们将 $\bar x_I\in\mathcal X^{|I|}$ 定义为把指标满足 $i\in I$ 的向量 $x_i$ 拼接而成的向量。

我们考虑设计一种分布式控制框架，使 $N$ 个智能体在有障碍物的环境中避开碰撞并到达各自的目标位置；各智能体由集合 $\mathcal V_a:=\{1,2,\ldots,N\}$ 中的一个指标标识。每个智能体的运动遵循一般的非线性控制仿射动力学：

$$
\dot x_i=f_i(x_i)+g_i(x_i)u_i,
\tag{1}
$$

其中，$x_i\in\mathcal X_i\subset\mathbb R^n$ 和 $u_i\in\mathcal U_i\subset\mathbb R^m$ 分别为第 $i$ 个智能体的状态和控制输入，并假设 $f_i:\mathbb R^n\to\mathbb R^n$、$g_i:\mathbb R^n\to\mathbb R^{n\times m}$ 局部 Lipschitz 连续。注意，也可以考虑各智能体动力学互不相同的异构多智能体系统。但为简便起见，我们只讨论所有智能体具有相同动力学的情形，即对所有 $i\in\mathcal V_a$，都有 $\mathcal X_i=\mathcal X$、$\mathcal U_i=\mathcal U$、$f_i=f$、$g_i=g$。为方便起见，我们还用拼接后的状态向量 $\bar x:=[x_1;x_2;\ldots;x_N]\in\mathcal X^N$ 和输入向量 $\bar u:=[u_1;u_2;\ldots;u_N]\in\mathcal U^N$ 来描述整个多智能体系统的运动，于是式（1）可等价地写为

$$
\dot{\bar x}=\bar f(\bar x)+\bar g(\bar x)\bar u,
\tag{2}
$$

其中 $\bar f$ 和 $\bar g$ 作相应定义。

设 $\mathcal P\subset\mathbb R^n$ 表示 $n$ 维环境中的位置集合（即 $n=2$ 或 $n=3$）。我们假设每个状态 $x\in\mathcal X$ 都对应一个位置 $p\in\mathcal P$，用 $\{p_i\}_{i\in\mathcal V_a}$ 表示各智能体状态向量中对应其位置的前 $n$ 个分量。对每个智能体 $i\in\mathcal V_a$，考虑一个目标位置 $p_i^g\in\mathcal P$，并将 $\bar p^g$ 定义为拼接后的目标向量。观测数据由每台机器人发出的 $n_{\mathrm{rays}}>0$ 条等间隔的激光雷达（LiDAR）射线组成，用于测量感知半径 $R>0$ 内障碍物的相对位置。为便于数学表述，令 $y_j^{(i)}\in\mathcal X$ 表示智能体 $i$ 的第 $j$ 条射线，其中前 $n$ 个分量存放位置，后 $n-n$ 个分量用零填充。再将聚合后的射线记为 $\bar y_i:=[y_1^{(i)};\ldots;y_{n_{\mathrm{rays}}}^{(i)}]\in\mathcal X^{n_{\mathrm{rays}}}$。为避免智能体间的碰撞，任意一对智能体都必须保持 $2r$ 的安全距离；为避开障碍物，对所有 $j=1,2,\ldots,n_{\mathrm{rays}}$，必须有 $|y_j^{(i)}|>r$，其中 $r>0$ 是能够容纳每个智能体整个实体的圆的半径。每个智能体 $i$ 的控制目标是在遍布障碍物的环境中行进并到达目标 $p_i^g$，具体如下。

**问题 1。** 设计分布式控制策略 $\pi_i$，使得对由 $N$ 个智能体组成的系统 $\bar x$ 及彼此不发生碰撞的目标位置 $\bar p^g$，每个智能体 $i\in\mathcal V_a$ 的闭环轨迹满足以下条件：

- **安全性（障碍物）：** $\|y_j^{(i)}(t)\|>r$，$\forall j=1,\ldots,n_{\mathrm{rays}}$，即智能体不会与障碍物碰撞。
- **安全性（其他智能体）：** 对所有 $t\ge 0$ 和 $j\ne i$，均有 $\|p_i(t)-p_j(t)\|>2r$，即智能体之间不会相互碰撞。
- **活性：** $\inf_{t\ge 0}\|p_i(t)-p_i^g\|=0$，即每个智能体最终到达其目标位置 $p_i^g$。

为解决问题 1，我们假设存在一个满足活性但不一定满足安全性的标称控制器，并构造一个基于图控制障碍函数（GCBF）的分布式控制策略，使系统同时满足安全性。

<h2 id="theory">III. 图控制障碍函数：多智能体系统的安全证书</h2>

基于文献 [28] 中的算法（GCBFv0），我们提出一种名为 GCBF+ 的改进算法，用来训练图控制障碍函数（GCBF），以根据多智能体系统的图结构编码避碰约束。我们用图神经网络（GNN）联合学习候选图控制障碍函数和避碰控制策略。我们的图神经网络架构能够处理数量可变的邻居，由此为多智能体系统的安全控制问题提供一种分布式、可扩展的解决方案。

### A. 利用图保证任意规模多智能体系统的安全性

我们首先回顾文献中常用于满足安全要求的控制障碍函数（CBF）概念 [17]。考虑系统 $\dot x=F(x,u)$，其中 $x\in\mathcal X\subset\mathbb R^n$、$u\in\mathcal U\subset\mathbb R^m$，且 $F:\mathbb R^n\times\mathbb R^m\to\mathbb R^n$。设 $\mathcal C\subset\mathcal X$ 为连续可微函数 $h:\mathcal X\to\mathbb R$ 的零超水平集，即 $\mathcal C=\{x\in\mathcal X:h(x)\ge 0\}$。若存在扩展 $\mathcal K_\infty$ 类函数 $\alpha:\mathbb R\to\mathbb R$ 使得下式成立，则 $h$ 为控制障碍函数：

$$
\sup_{u\in\mathcal U}\left[\frac{\partial h}{\partial x}F(x,u)+\alpha\bigl(h(x)\bigr)\right]\ge 0,\qquad \forall x\in\mathcal X.
\tag{3}
$$

令 $\mathcal S\subset\mathcal X$ 表示安全集，控制目标是让系统轨迹不离开该集合。若 $\mathcal C\subset\mathcal S$，则控制障碍函数的存在意味着存在能够使系统保持安全的控制输入 $u$ [18]。

我们在控制障碍函数的基础上定义图控制障碍函数这一新概念，用于刻画任意规模多智能体系统的安全性。为此，我们先定义本文所用的图结构。

有向图是一个有序对 $\mathcal G=(\mathcal V,\mathcal E)$，其中 $\mathcal V$ 是节点集，$\mathcal E\subset\{(i,j)\mid i\in\mathcal V_a,\ j\in\mathcal V\}$ 是边集，表示信息从发送节点 $j$（下文称为邻居）流向接收智能体 $i$。对于任意图 $\mathcal G=(\mathcal V,\mathcal E)$，令 $\tilde{\mathcal N}_i$ 表示智能体 $i\in\mathcal V_a$ 的发送节点集合。对于所考虑的多智能体系统，我们定义节点集 $\mathcal V=\mathcal V_a\cup\mathcal V_o$，其中 $\mathcal V_a$ 包含所有智能体，$\mathcal V_o$ 包含所有智能体发出的激光雷达射线的命中点。当某个观测点与观测该点的智能体之间的距离在感知半径 $R>2r>0$ 内时，就在二者之间定义一条边。

给定 $n$、感知半径 $R$、安全半径 $r$ 以及 $n_{\mathrm{rays}}$，将 $M-1\in\mathbb N$ 定义为邻域内所有智能体均保持安全时，每个接收智能体节点可拥有的发送邻居数的最大值。为简化安全性分析，将 $\mathcal N_i\subseteq\tilde{\mathcal N}_i$ 定义为距离智能体 $i$ 最近的 $M$ 个邻居节点的集合，其中也包括智能体 $i$ 自身。<sup><a href="#note-1">[1]</a></sup> 接下来，定义 $\bar x_{\mathcal N_i}\in\mathcal X^M$ 为将 $x_i$ 和邻居节点状态拼接而成、大小固定为 $M$ 的向量；如果 $\mathcal N_i<M$，则用一个常向量填充。

<p class="paper-footnote" id="note-1"><strong>[1]</strong> 距离相同时，选择指标较小的智能体。</p>

**注 1。** 我们按上述方式定义 $M$，使得对于 $i\in\mathcal V_a$，在不发生碰撞的情况下，邻居指标集 $\mathcal N_i$ 只有在距离为 $R$ 时才可能发生变化（见附录 A）。

<h3 id="certificate">B. 图控制障碍函数</h3>

我们将 $N$ 个智能体组成的多智能体系统的安全集 $\mathcal S_N\subset\mathcal X^N$ 定义为满足问题 1 中安全性的所有系统状态 $\bar x$ 的集合，即

$$
\mathcal S_N:=\left\{\bar x\in\mathcal X^N\ \middle|\ \left(y_j^{(i)}>r,\ \forall i\in\mathcal V_a,\ \forall j\in n_{\mathrm{rays}}\right)\wedge\left(\min_{\substack{i,j\in\mathcal V_g,\ i\ne j}}\|p_i-p_j\|>2r\right)\right\}.
\tag{4}
$$

于是，多智能体系统的不安全集（也称规避集）$\mathcal A_N=\mathcal X^N\setminus\mathcal S_N$ 定义为 $\mathcal S_N$ 的补集。下面给出图控制障碍函数的定义。

**定义 1（图控制障碍函数）。** 对于连续可微函数 $h:\mathcal X^M\to\mathbb R$，若存在一个扩展 $\mathcal K_\infty$ 类函数 $\alpha$，且对多智能体系统中的每个智能体 $i\in\mathcal V_a$ 都存在一个控制策略 $\pi_i:\mathcal X^M\to\mathcal U$，使得对 $N\ge M$ 时的所有 $\bar x\in\mathcal X^N$，均有

$$
\dot h(\bar x_{\mathcal N_i})+\alpha\bigl(h(\bar x_{\mathcal N_i})\bigr)\ge 0,\qquad \forall i\in\mathcal V_a,
\tag{5}
$$

则称 $h$ 为图控制障碍函数（GCBF）。其中

$$
\dot h(\bar x_{\mathcal N_i})=\sum_{j\in\mathcal N_i}\frac{\partial h(\bar x_{\mathcal N_i})}{\partial x_j}\bigl(f(x_j)+g(x_j)u_j\bigr),
\tag{6}
$$

且 $u_j=\pi_j(\bar x_{\mathcal N_j})$。

**假设 1。** 对给定的智能体 $i\in\mathcal V_a$，满足 $\|p_i-p_j\|\ge R$ 的邻居节点 $j$ 不影响图控制障碍函数 $h$。具体而言，对于任意邻域集合 $\mathcal N_i$，令 $\mathcal N_i^{<R}$ 表示 $\mathcal N_i$ 中严格位于感知半径 $R$ 以内的邻居集合，即

$$
\mathcal N_i^{<R}:=\{j:\|p_i-p_j\|<R,\ j\in\mathcal N_i\}.
\tag{7}
$$

则：

1. $h$ 对距离达到 $R$ 的节点的梯度为零，即

   $$
   \frac{\partial h}{\partial x_j}(\bar x_{\mathcal N_i})=0,\qquad \forall j\in\mathcal N_i\setminus\mathcal N_i^{<R}.
   \tag{8}
   $$

2. 只保留 $\mathcal N_i^{<R}$ 中的邻居时，$h$ 的值保持不变，即

   $$
   h(\bar x_{\mathcal N_i})=h(\bar x_{\mathcal N_i^{<R}}).
   \tag{9}
   $$

**注 2。** 我们引入假设 1，是为了在智能体 $i$ 的邻居指标集 $\mathcal N_i(t)$ 发生变化而使 $\bar x_{\mathcal N_i}(t)$ 出现不连续的情况下，仍能保证 $t\mapsto h(\bar x_{\mathcal N_i}(t))$ 是连续可微函数（见附录 B）。

**注 3。** 满足假设 1 的一种方式是令 $h$ 取如下形式：

$$
 h(\bar x_{\mathcal N_i})=\xi_1\!\left(\sum_{j\in\mathcal N_i}w(x_i,x_j)\,\xi_2(x_i,x_j)\right),
\tag{10}
$$

其中，$\xi_1:\mathbb R^\rho\to\mathbb R$ 和 $\xi_2:\mathcal X\times\mathcal X\to\mathbb R^\rho$ 是两个编码函数，$\rho$ 是特征空间的维数；$w:\mathcal X\times\mathcal X\to\mathbb R$ 是一个连续可微函数，每当 $\|p_i-p_j\|\ge R$ 时，均有 $w(x_i,x_j)=0$ 且 $\frac{\partial w}{\partial x_j}(x_i,x_j)=0$。实际应用中，我们采用式（10）形式的图注意力机制 [63] 来实现假设 1，并将在第 IV-A 节介绍该机制。

<figure class="paper-figure"><img src="files/figures/original-2.webp" alt="Figure 2" loading="lazy"></figure>

**图 2：图控制障碍函数的等值线。** 固定智能体 0 的邻域 $\mathcal N_0$，改变智能体 0 的位置 $p_0$，绘制学习得到的图控制障碍函数 $h_\theta$ 的等值线。由于智能体 3 位于智能体 0 的感知半径之外，即它不是智能体 0 的邻居，因此它对 $h(\bar x_{\mathcal N_0})$ 的取值没有影响。图中标注：智能体；感知半径 $R=0.5$；障碍物。

在假设 1 下，图控制障碍函数能够证明，在适当选择控制输入时，其零超水平集是前向不变的。对于图控制障碍函数 $h$，用 $\mathcal C_h\subset\mathcal X^M$ 表示 $h$ 的零超水平集：

$$
\mathcal C_h:=\{\tilde x\in\mathcal X^M\mid h(\tilde x)\ge 0\},
\tag{11}
$$

并将 $\mathcal C_N\subset\mathcal X^N$ 定义为所有满足对任意 $i\in\mathcal V_a$ 均有 $\bar x_{\mathcal N_i}\in\mathcal C_h$ 的 $N$ 智能体系统状态所构成的集合，即

$$
\mathcal C_N:=\bigcap_{i=1}^N\mathcal C_{N,i},
\tag{12}
$$

其中

$$
\mathcal C_{N,i}:=\{\bar x\in\mathcal X^N\mid\bar x_{\mathcal N_i}\in\mathcal C_h\}.
\tag{13}
$$

下面给出图控制障碍函数的安全保证。

**定理 1。** 假设 $h$ 是满足假设 1 的图控制障碍函数，且对每个 $N\in\mathbb N$，均有 $\mathcal C_N\subset\mathcal S_N$。那么，对任意 $N\in\mathbb N$，若多智能体系统的初始条件为 $\bar x(0)\in\mathcal C_N$，则在任意局部 Lipschitz 连续的控制输入 $\bar u:\mathcal X^N\to\mathcal U_{\mathrm{safe}}^N$ 作用下，所得闭环轨迹对所有 $t\ge 0$ 都满足 $\bar x(t)\in\mathcal S_N$，其中

$$
\mathcal U_{\mathrm{safe}}^N:=\left\{\bar u\in\mathcal U^N\ \middle|\ \dot h(\bar x_{\mathcal N_i})+\alpha\bigl(h(\bar x_{\mathcal N_i})\bigr)\ge 0,\ \forall i\in\mathcal V_a\right\},
\tag{14}
$$

$h$ 的时间导数由式（6）给出。

由定理 1 可知，对于任意 $N\in\mathbb N$，集合 $\mathcal C_N$ 都是一个安全控制不变集 [64]。图 2 给出了图控制障碍函数的一个示例。

与传统的利用控制障碍函数证明前向不变性的方法 [18] 不同，定理 1 的证明更为复杂，因为必须处理智能体 $i\in\mathcal V_a$ 的邻域 $\mathcal N_i$ 变化时所产生的动力学不连续。我们利用假设 1 处理这类离散跳变。定理 1 的证明见附录 B。

**注 4。** 注意，定理 1 证明了单个图控制障碍函数可以为任意规模 $N\in\mathbb N$ 的多智能体系统提供安全证书。相比之下，文献 [28] 仅证明了图控制障碍函数能够保证某个特定 $N$ 下的安全性。这使我们对所提算法的理论认识更贴近实验结果：我们观察到，新的 GCBF+ 算法虽然仅使用 8 个智能体进行训练，却能够扩展到 1000 多个智能体。

**注 5。** 注意，只要定理 1 中的交集满足 $\mathcal C_N\subset\mathcal S_N$，就不要求每个 $\mathcal C_{N,i}$ 都是 $\mathcal S_N$ 的子集。例如，如果 $\mathcal S_N$ 可写成各集合 $\mathcal S_{N,i}$ 的交集，即 $\mathcal S_N=\bigcap_{i=1}^N\mathcal S_{N,i}$，那么只要对所有 $i\in\mathcal V_a$ 均有 $\mathcal C_{N,i}\subseteq\mathcal S_{N,i}$，就足以得到 $\mathcal C_N\subseteq\mathcal S_N$，因为

$$
\mathcal C_N:=\bigcap_{i=1}^N\mathcal C_{N,i}\subseteq\bigcap_{i=1}^N\mathcal S_{N,i}=: \mathcal S_N.
\tag{15}
$$

实际应用中，我们采用这一方式，对每个智能体 $i\in\mathcal V_a$ 定义

$$
\mathcal S_{N,i}:=\left\{\bar x\in\mathcal X^N\ \middle|\ \left(y_j^{(i)}>r,\ \forall j\in n_{\mathrm{rays}}\right)\wedge\left(\min_{\substack{j\in\mathcal V_a,\ i\ne j}}\|p_i-p_j\|>2r\right)\right\}.
\tag{16}
$$

### C. 安全控制策略的综合

对于多目标的问题 1，我们在先前的 GCBFv0 工作 [28] 中采用分层方法处理到达目标和安全两个目标，用标称控制器满足活性要求。训练时，我们在损失函数中加入一项，使学习得到的控制器尽可能接近标称控制器。部署时，GCBFv0 采用切换机制，在用于到达目标的标称控制器和学习得到的避碰控制器之间切换。然而，新增的标称控制器损失项会与保障安全的控制障碍函数损失项相互竞争，常常导致安全性或目标到达性二者之一被牺牲。

在本文中，我们采用不同的机制来编码活性。给定面向目标到达的标称控制器 $u_i^{\mathrm{nom}}=\pi_{\mathrm{nom}}(x_i,p_i^g)$，我们使用优化框架设计一个满足安全约束的控制器，使其与仅满足活性要求的标称控制器的偏差尽可能小。<sup><a href="#note-2">[2]</a></sup> 给定图控制障碍函数 $h$ 和一个 $\mathcal K_\infty$ 类函数 $\alpha$，下列集中式优化问题的一个解能够使所有智能体保持在安全区域内 [18]：

$$
\min_{\bar u}\quad\sum_{i\in\mathcal V_a}\|u_i-u_i^{\mathrm{nom}}\|^2,
\tag{17a}
$$

$$
\text{约束条件：}\quad u_i\in\mathcal U,\qquad \forall i\in\mathcal V_a,
\tag{17b}
$$

$$
\sum_{j\in\mathcal N_i}\frac{\partial h}{\partial x_j}\bigl(f(x_j)+g(x_j)u_j\bigr)\ge -\alpha\bigl(h(\bar x_{\mathcal N_i})\bigr),\qquad \forall i\in\mathcal V_a.
\tag{17c}
$$

注意，式（17c）关于决策变量 $\bar u$ 是线性的。当输入约束集 $\mathcal U$ 为凸多面体时，式（17）是一个二次规划（QP）问题，可在机器人应用中高效地在线求解 [17]。我们将策略 $\pi_{\mathrm{QP}}:\mathcal X^N\to\mathcal U^N$ 定义为二次规划（17）在多智能体系统状态 $\bar x$ 下的解。注意，式（17）并不是一个用于计算控制策略的分布式框架，因为 $u_i$ 通过约束（17c）与所有其他智能体的控制输入间接耦合。尽管已有研究使用分布式二次规划求解器求解式（17）（例如见 [65]），但在实际应用中，这些方法并不容易用于大规模多智能体系统的实时控制综合。为此，我们使用一种基于神经网络的控制策略，无须在线求解集中式二次规划。下一节将介绍联合学习图控制障碍函数和分布式安全控制策略的训练方案。

<p class="paper-footnote" id="note-2"><strong>[2]</strong> 本文在实验中使用了简单的控制器，例如基于 LQR 和 PID 的标称控制器。</p>

<h2 id="method">IV. GCBF+：学习图控制障碍函数与分布式控制策略的框架</h2>

<h3 id="gnn">A. 基于神经网络的图控制障碍函数与分布式控制策略</h3>

基于第 III-A 节介绍的任意规模多智能体系统的图表示，我们采用图神经网络（GNN）来学习图控制障碍函数 $h_\theta$ 和分布式控制策略 $\pi_\phi$，其参数分别为 $\theta$ 和 $\phi$。我们为图 $\mathcal G$ 的节点和边分别构造节点特征和边特征，将多智能体系统的图转换为 GNN 的输入特征。为了学习能够到达不同目标位置的目标条件控制策略，我们在输入特征中为每个智能体引入一个目标节点，并添加一条连接该智能体与其目标的边。

**节点特征和边特征。** 节点特征 $v_i\in\mathbb R^{\rho_v}$ 编码各节点自身的信息。本文取 $\rho_v=3$，用节点特征 $v_i$ 对节点类型进行独热编码，类型包括智能体节点、目标节点和 LiDAR 射线命中点节点。边特征 $e_{ij}\in\mathbb R^{\rho_e}$ 表示节点 $j$ 向智能体 $i$ 传递的信息，取决于节点 $i$ 和 $j$ 的状态；其中 $\rho_e>0$ 为边特征的维数。由于安全目标取决于相对位置，边特征的一个分量为相对位置 $p_{ij}=p_j-p_i$。其余边特征可根据系统动力学选取，例如，对于双积分器动力学，可选用相对速度。

**GNN 结构。** GNN 能够处理大小可变的输入，因此当 $|\widetilde{\mathcal N}_i|\ne M$ 时，无需对图控制障碍函数的输入进行填充或截断，使其成为固定大小的向量。我们将 $h_\theta$ 的输入定义为特征 $z_i=[z_{i1}^{\top},z_{i2}^{\top},\ldots,z_{i|\widetilde{\mathcal N}_i|}^{\top}]^{\top}$，其中 $z_{ij}=[v_i,v_j,e_{ij}]^{\top}$。在用于图控制障碍函数的 GNN 中，首先用多层感知机（MLP）$\psi_{\theta_1}$ 将每个 $z_{ij}$ 编码到特征空间，得到 $q_{ij}=\psi_{\theta_1}(z_{ij})$。接下来用图注意力机制 [63] 聚合每个节点的邻居特征，即

$$
q_i=\sum_{j\in\widetilde{\mathcal N}_i}
\underbrace{\operatorname{softmax}\!\left(\psi_{\theta_2}(q_{ij})\right)}_{w_{ij}}
\psi_{\theta_3}(q_{ij}).
\tag{18}
$$

其中，$\psi_{\theta_2}$ 和 $\psi_{\theta_3}$ 是分别由 $\theta_2$ 和 $\theta_3$ 参数化的两个神经网络。文献 [66] 通常将 $\psi_{\theta_2}$ 称为“门控”神经网络。由此得到的注意力权重 $w_{ij}\in[0,1]$（且 $\sum_{j\in\mathcal N_i}w_{ij}=1$）反映了发送节点 $j$ 对智能体 $i$ 的重要程度。注意，在 GNN 中采用注意力机制对满足假设 1 至关重要。我们在实验中观察到，无须额外监督，当智能体间距离趋近于 $R$ 时，注意力权重及其导数都趋近于 0，因此满足假设 1（见注 3 和图 4）。随后，将式（18）中聚合得到的信息 $q_i$ 输入另一个 MLP $\psi_{\theta_4}$，得到每个智能体的图控制障碍函数输出值 $h_i=\psi_{\theta_4}(q_i)$。控制策略 $\pi_\phi$ 采用相同的 GNN 结构。由于智能体 $i$ 的输入特征 $z_i$ 只取决于其邻居 $\widetilde{\mathcal N}_i$，与式（17）不同，$\pi_\phi$ 是分布式策略。

<figure class="paper-figure"><img src="files/figures/original-4.webp" alt="Figure 4" loading="lazy"></figure>

**图 4：实际中对假设 1 的满足情况。** 在感知半径 $R=0.5$ 时，利用多条轨迹绘制式（18）中注意力权重 $w_{ij}$ 随智能体间距离 $d_{ij}$ 的变化。即使没有显式监督，当智能体间距离 $d_{ij}$ 趋近于 $R$ 时，权重 $w_{ij}$ 也趋近于 0。这表明，借助注 3 所述的方法，GCBF+ 能够自动学会满足假设 1。图中横轴为智能体间距离 $d_{ij}$，纵轴为注意力权重 $w_{ij}$。

<h3 id="loss">B. GCBF+ 损失函数</h3>

我们通过最小化 CBF 损失 $\mathcal L_{\mathrm{CBF}}(\theta,\phi)$ 和控制损失 $\mathcal L_{\mathrm{ctrl}}(\phi)$ 之和，训练图控制障碍函数 $h_\theta$ 和分布式控制器 $\pi_\phi$：

$$
\mathcal L(\theta,\phi)=\mathcal L_{\mathrm{CBF}}(\theta,\phi)+\mathcal L_{\mathrm{ctrl}}(\phi).
\tag{19}
$$

CBF 损失 $\mathcal L_{\mathrm{CBF}}(\theta,\phi)$ 和控制损失 $\mathcal L_{\mathrm{ctrl}}(\phi)$ 均定义为对各智能体损失的求和：

$$
\mathcal L_{\mathrm{CBF}}(\theta,\phi):=\sum_{i\in\mathcal V_a}\mathcal L_{\mathrm{CBF},i}(\theta,\phi),
\tag{20a}
$$

$$
\mathcal L_{\mathrm{ctrl}}(\phi):=\sum_{i\in\mathcal V_a}\mathcal L_{\mathrm{ctrl},i}(\phi).
\tag{20b}
$$

用 $\mathcal D_{\mathcal C,i}$ 和 $\mathcal D_{\mathcal A,i}$ 分别表示由安全控制不变区域和不安全区域中已标注的输入特征组成的集合。CBF 损失 $\mathcal L_{\mathrm{CBF},i}$ 惩罚违反图控制障碍函数条件（5）的情形，以及违反下述充分安全要求的情形：零超水平集 $\mathcal C_{N,i}$ 是 $\mathcal S_{N,i}$ 的子集（见注 5）：

$$
\begin{aligned}
\mathcal L_{\mathrm{CBF},i}(\theta,\phi)
&:=\eta_{\mathrm{deriv}}\sum_{z_i}\bigl[\gamma-\dot h_\theta(z_i)-\alpha(h_\theta(z_i))\bigr]^+\\
&\quad+\sum_{z_i\in\mathcal D_{\mathcal C,i}}[\gamma-h_\theta(z_i)]^+
+\sum_{z_i\in\mathcal D_{\mathcal A,i}}[\gamma+h_\theta(z_i)]^+.
\end{aligned}
\tag{21}
$$

其中，超参数 $\gamma>0$ 用于鼓励满足严格不等式，$\eta_{\mathrm{deriv}}>0$ 则为满足图控制障碍函数条件（5）的损失项赋权。我们采用线性 $\mathcal K$ 类函数 $\alpha(h)=\bar\alpha h$，其中 $\bar\alpha>0$ 为常数。下文略作符号复用，用 $\alpha$ 表示 $\bar\alpha$。控制损失 $\mathcal L_{\mathrm{ctrl},i}$ 鼓励所学控制器 $\pi_\phi$ 贴近二次规划（QP）控制器 $\pi_{\mathrm{QP}}$。后者是将上一个学习步骤得到的图控制障碍函数 $h_\theta$ 作为 $h$ 代入式（17）后求得的 QP 解，也就是能够维持安全、且最接近 $\pi_{\mathrm{nom}}$ 的控制策略：

$$
\mathcal L_{\mathrm{ctrl},i}(\phi):=\eta_{\mathrm{ctrl}}\,\lVert\pi_\phi(z_i)-\pi_{\mathrm{QP},i}(\bar x)\rVert,
\tag{22}
$$

其中，$\eta_{\mathrm{ctrl}}$ 为控制损失的权重，$\pi_{\mathrm{QP},i}(\bar x)\in\mathcal U$ 为 $\pi_{\mathrm{QP}}(\bar x)$ 的第 $i$ 个分量。

计算损失函数 $\mathcal L$ 的一项难点是求时间导数 $\dot h_\theta$。与文献 [56] 类似，我们用差分 $(h_\theta(z_i(t_{k+1}))-h_\theta(z_i(t_k)))/\delta t$ 估计 $\dot h_\theta$，其中 $\delta t=t_{k+1}-t_k$ 是仿真时间步长。若邻居集合 $\widetilde{\mathcal N}_i$ 在 $t_k$ 与 $t_{k+1}$ 之间发生变化，估计 $\dot h_\theta$ 就可能遇到问题。不过，如第 IV-A 节所述，学得的注意力权重满足假设 1。因而根据注 2，$h$ 连续可微，$\dot h_\theta$ 的估计也具有良好的性质。注意，$\dot h_\theta$ 不仅涉及智能体 $i$ 的控制输入，还涉及邻居智能体 $j\in\mathcal N_i$ 的控制输入。因此，在训练中使用梯度下降对 $\mathcal L_i(\theta,\phi)$ 进行反向传播时，梯度不仅传到智能体 $i$ 的控制器，也传到 $\widetilde{\mathcal N}_i$ 中所有邻居的控制器。<sup><a href="#note-3">[3]</a></sup> 训练过程的更多细节见第 V-A 节。图 3 概括了训练架构。

<figure class="paper-figure"><img src="files/figures/original-3.webp" alt="Figure 3" loading="lazy"></figure>

**图 3：GCBF+ 训练架构。** 训练时，使用上一步学得的控制策略 $\pi_\phi$，将采样的输入特征标注为属于安全控制不变集合 $\mathcal D_{\mathcal C}$ 或不安全集合 $\mathcal D_{\mathcal A}$。在 CBF-QP 中，使用用于到达目标的标称控制策略 $\pi_{\mathrm{nom}}$ 和先前学得的图控制障碍函数 $h_\theta$，生成 $\pi_{\mathrm{QP}}$。最后，由 QP 策略和 CBF 条件共同定义损失 $\mathcal L$。图中模块与流程包括：已训练的控制器（$\pi_\phi$）、采样的输入特征（$\{z_i\}$）、图控制障碍函数（$h_\theta,\dot h_\theta$）、已标注数据（$\mathcal D_{\mathcal C},\mathcal D_{\mathcal A}$）、标称策略（$\pi_{\mathrm{nom}}$）、QP 策略（$\pi_{\mathrm{QP}}$）、损失计算（$\mathcal L_{\mathrm{CBF}}(\theta,\phi)$、$\mathcal L_{\mathrm{ctrl}}(\phi)$ 和 $\mathcal L(\theta,\phi)$）、反向传播和数据采集。

<p class="paper-footnote" id="note-3"><strong>[3]</strong> 再次强调，测试时 $\pi_\phi$ 不需要邻居的控制输入。</p>

**注 6（新损失函数的优点）。** 以往工作 [28]、[40] 在控制损失项中使用标称策略 $\pi_{\mathrm{nom}}$，而非 $\pi_{\mathrm{QP}}$。因此，这些方法必须在避免碰撞与到达目标之间权衡，所学策略往往不是最优的：有时为满足活性要求而牺牲安全性，有时则相反。相比之下，我们提出的形式允许损失收敛到零，无须作此权衡。

图 5 绘制了一个智能体在前往目标的路上遇到障碍物时的闭环轨迹，对比了分别在控制损失中使用 $\pi_{\mathrm{nom}}$ 和 $\pi_{\mathrm{QP}}$ 所学得的策略。采用 $\pi_{\mathrm{nom}}$ 时，若 $\eta_{\mathrm{ctrl}}$ 较小，学得的控制器会过度优先考虑安全，表现得较为保守，如图 5 左上所示；若 $\eta_{\mathrm{ctrl}}$ 较大，学得的策略则会过度优先考虑到达目标，导致不安全行为，如右上所示。选取最优的 $\eta_{\mathrm{ctrl}}$ 值，可得到上排中图所示的理想行为。相比之下，在控制损失中使用 $\pi_{\mathrm{QP}}$ 时，目标到达与安全对应的损失不再相互竞争，无须大量调整超参数即可得到理想行为，如图 5 下排所示。需要注意的是，使用 $\pi_{\mathrm{nom}}$ 时，即使 $\eta_{\mathrm{ctrl}}$ 取最优值，学得的控制输入（黑色箭头）也与标称输入（橙色箭头）不一致。因此，在这类损失函数设计中，除非标称策略本身也是安全的，否则总损失可能无法收敛到零。另一方面，采用 $\pi_{\mathrm{QP}}$ 时，两种控制输入的取值更为接近，使总损失能够收敛到 0。

<figure class="paper-figure"><img src="files/figures/original-5.webp" alt="Figure 5" loading="lazy"></figure>

**图 5：不同控制损失选择的比较。** 与 GCBFv0 [28] 一样使用 $\pi_{\mathrm{nom}}$ 时（上排），所学策略 $\pi_\phi$ 对 $\eta_{\mathrm{ctrl}}$ 的取值较为敏感，因为接近 $\pi_{\mathrm{nom}}$ 的策略 $\pi_\phi$ 可能不安全，也可能不满足图控制障碍函数条件（5）。因此，$\eta_{\mathrm{ctrl}}$ 决定 $\mathcal L_{\mathrm{CBF}}$ 和 $\mathcal L_{\mathrm{ctrl}}$ 的相对权重，选择该值时必须在接近 $\pi_{\mathrm{nom}}$ 与维持安全之间取得平衡。相比之下，由 $\pi_{\mathrm{QP}}$ 的定义（17）可知，控制策略 $\pi_\phi$ 已经是安全的。因此，采用 GCBF+ 的做法，在控制损失中使用 $\pi_{\mathrm{QP}}$ 时，$\pi_\phi$ 的安全性对 $\eta_{\mathrm{ctrl}}$ 的取值并不敏感。图中控制损失为 $\eta_{\mathrm{ctrl}}\lVert\pi_{\phi,i}-\pi_{\mathrm{BC},i}\rVert$；上排（GCBFv0）取 $\pi_{\mathrm{BC},i}:=\pi_{\mathrm{nom},i}$，下排（GCBF+）取 $\pi_{\mathrm{BC},i}:=\pi_{\mathrm{QP},i}$；三列从左至右分别取 $\eta_{\mathrm{ctrl}}=10^{-6},10^{-4},10^{-2}$。

<h3 id="labels">C. 数据采集与标注</h3>

训练数据 $\{z_i\}$ 从多个场景中采集，损失则通过在每个样本点上评估 CBF 条件来计算。我们采用同策略数据采集方式，定期运行所学控制器 $\pi_\phi$ 来采集数据，以便让训练与测试的数据分布更一致。

在将训练数据标注到 $\mathcal D_{\mathcal C,i}$ 或 $\mathcal D_{\mathcal A,i}$ 时，需要注意：即使输入特征 $z_i$ 对应的当前状态未发生碰撞，在执行器受限的情况下，未来仍可能无法避免碰撞。例如，当加速度受限时，速度过快的智能体可能来不及停下，碰撞因而不可避免。所以不能仅凭输入特征在当前时间步没有碰撞，就一律将其标注为属于 $\mathcal D_{\mathcal C,i}$；还必须存在能够使其在未来保持安全的控制策略。然而，如文献 [67]、[68]、[69]、[45]、[70] 所指出的，对高维非线性系统计算无限时域控制不变集在计算上十分困难，通常需要采用各种近似方法。本文采用所学策略的有限时间可达集进行近似。在任一学习步骤中，给定图 $\mathcal G$ 及其对应的输入特征 $z_i$（$i\in\mathcal V_a$），我们使用上一轮迭代学得的策略向前推演系统轨迹，共推演 $T$ 个时间步。如果智能体 $i$ 的整条轨迹都保持在安全集 $\mathcal S_{N,i}$ 内，就将 $z_i$ 加入 $\mathcal D_{\mathcal C,i}$；如果 $z_i$ 对应的状态已发生碰撞，则将它加入 $\mathcal D_{\mathcal A,i}$；其余情形不予标注。当 $T\to\infty$ 时，这一过程可恢复无限时域控制不变集，但实际计算不可行。因此我们选取一个较大但有限的 $T$ 值，并发现这样做在实践中效果足够好。

**注 7（控制不变标签的重要性）。** GCBFv0 [28] 在训练中并未使用安全控制不变集这一概念。相反，与以往工作 [42]、[71]、[40] 类似，它要求所学 CBF 在整个安全集 $\mathcal S_{N,i}$ 上为正，即便对那些不具备控制不变性的状态也是如此。以往工作曾尝试在安全集和不安全集之间引入间隔来缓解此类问题，但对于具有高相对阶的动力学系统，这样做不太可能得到控制不变集。如文献 [45] 所述，如果安全集 $\mathcal S_{N,i}$ 不是控制不变的，就不存在在 $\mathcal S_{N,i}$ 上为正的有效 CBF。我们随后在第 VI-C 节考察了控制不变标签质量的重要性，标签质量由 $T$ 控制。结果发现，$T$ 较小时，对控制不变集 $\mathcal C_{N,i}$ 的近似较差，导致安全率大幅下降。这在一定程度上解释了 GCBF+ 相比 GCBFv0 的性能提升。

<h2 id="implementation">V. 实验：实现细节</h2>

本节介绍实验细节，包括 GCBF+ 和基线算法的实现，以及各环境的具体设置。

**实验环境。** 我们在五种不同的环境中开展实验，其中三种为二维环境（SingleIntegrator、DoubleIntegrator、DubinsCar），两种为三维环境（LinearDrone、CrazyflieDrone）。详情见附录 C。所有环境均设 $R=0.5$、$r=0.05$。每次实验共运行 $4096$ 个时间步。

**评价标准。** 我们用安全率、到达率和成功率评价所选算法的性能。安全率是指在整个实验期间既不与障碍物也不与其他智能体发生碰撞的智能体占全部智能体的比例。目标到达率，简称到达率，是指在实验结束前到达目标位置的智能体所占的比例。成功率是指既保持安全又到达目标的智能体所占的比例。值得指出的是，文献 [56] 使用的安全指标容易引起误解，因为它把无碰撞状态所占的比例作为安全率。在每种环境中，我们用不同的随机种子训练三个策略，并对每个策略在 32 组随机选取的初始位置和目标位置上进行评估。我们报告三个策略各自 32 组测试所得比率的均值和标准差（即 96 次实验的平均表现）。

### A. 实现细节

我们的学习框架包含两个神经网络模型：图控制障碍函数 $h_\theta$ 和控制器 $\pi_\phi$。$h_\theta$ 和 $\pi_\phi$ 中各 MLP 的层尺寸见表 I。为简化训练，我们定义 $\pi_\phi=\pi_\phi^{\mathrm{NN}}+\pi_{\mathrm{nom}}$，其中 $\pi_\phi^{\mathrm{NN}}$ 为神经网络控制器，$\pi_{\mathrm{nom}}$ 为标称控制器，使得 $\pi_\phi^{\mathrm{NN}}$ 只需学习相对于 $\pi_{\mathrm{nom}}$ 的偏差。

**表 I：GNN 所用 MLP 的隐藏层与输出层尺寸。**

| MLP | 隐藏层尺寸 | 输出层尺寸 |
| --- | --- | --- |
| $\psi_{\theta_1}$ | $256\times256$ | $128$ |
| $\psi_{\theta_2}$ | $128\times128$ | $1$ |
| $\psi_{\theta_3}$ | $256\times256$ | $128$ |
| $\psi_{\theta_4}$ | $256\times256$ | $h_\theta$ 为 $1$，$\pi_\phi$ 为 $m$ |

训练中，我们使用 Adam [72] 对神经网络执行 $1000$ 步优化。在配备第 13 代 Intel(R) Core(TM) i7-13700KF CPU（3400 MHz）和 NVIDIA RTX 3090 GPU 的设备上，训练耗时约 3 小时。我们按照表 II 选取损失 $\mathcal L$ 的超参数，其中 “lr cbf” 和 “lr policy” 分别表示图控制障碍函数 $h_\theta$ 和控制策略 $\pi_\phi$ 的学习率。所有环境均设 $\alpha=1.0$、$\gamma=0.02$、$\eta_{\mathrm{deriv}}=0.2$。

**表 II：训练使用的超参数。**

| 环境 | $T$ | $\eta_{\mathrm{ctrl}}$ | lr policy | lr GCBF |
| --- | ---: | ---: | ---: | ---: |
| SingleIntegrator | $1$ | $10^{-4}$ | $10^{-5}$ | $10^{-5}$ |
| DoubleIntegrator | $32$ | $10^{-4}$ | $10^{-5}$ | $10^{-5}$ |
| DubinsCar | $32$ | $10^{-5}$ | $3\times10^{-5}$ | $3\times10^{-5}$ |
| LinearDrone | $32$ | $10^{-3}$ | $10^{-5}$ | $10^{-5}$ |
| CrazyflieDrone | $32$ | $3\times10^{-5}$ | $10^{-5}$ | $10^{-4}$ |

### B. 基线方法

我们将提出的 GCBF+ 方法与 GCBFv0 [28]、InforMARL [29]，以及手工设计的集中式和分布式 CBF-QP [23] 进行比较。我们使用文献 [28] 中 GCBFv0 的修改版，去掉了在线策略细化步骤，因为该步骤在执行时需要智能体经过多轮通信来交换控制输入，而且在执行器受限时无法正常工作。

InforMARL 是 MAPPO [16] 的一种变体，其行动者网络和评论家网络均采用 GNN 架构。我们采用由三项组成的奖励函数。首先，惩罚偏离标称控制器的行为，即

$$
R_{\mathrm{nom},i}:=-\frac12\lVert u_i-u_i^{\mathrm{nom}}\rVert^2.
\tag{23}
$$

为提升性能，我们为到达目标设置一个稀疏奖励项，即

$$
R_{\mathrm{goal},i}:=
\begin{cases}
1.0, & \lVert p_i-p_i^g\rVert\le 2r,\\
0, & \text{其他情况}.
\end{cases}
\tag{24}
$$

与文献 [73]、[74] 类似，我们向奖励函数加入以下碰撞惩罚项，以纳入安全要求：

$$
R_{\mathrm{col},i}:=\max_j R_{\mathrm{col},ij},
\tag{25}
$$

$$
R_{\mathrm{col},ij}:=
\begin{cases}
-1, & \lVert p_i-p_j\rVert<2r,\\
\dfrac{\lVert p_i-p_j\rVert}{2r}-2, & 2r\le\lVert p_i-p_j\rVert\le 4r,\\
0, & 4r<\lVert p_i-p_j\rVert,
\end{cases}
\tag{26}
$$

其中最大值是在 $j\in\widetilde{\mathcal N}_i$ 的范围内取得的。每个智能体 $i$ 的最终奖励函数由上述三项分别乘以权重 $\lambda_{\mathrm{nom}}$、$\lambda_{\mathrm{goal}}$ 和 $\lambda_{\mathrm{col}}>0$ 后相加得到：

$$
R_i:=\lambda_{\mathrm{nom}}R_{\mathrm{nom},i}+\lambda_{\mathrm{goal}}R_{\mathrm{goal},i}+\lambda_{\mathrm{col}}R_{\mathrm{col},i}.
\tag{27}
$$

对于手工设计的 CBF-QP，我们为每对智能体 $(i,j)$ 定义一个成对的 CBF，采用如下高阶 CBF [75]、[76]：<sup><a href="#note-4">[4]</a></sup>

$$
h_0=\sum_{l\in\mathcal P}(p_i^l-p_j^l)^2-(2r)^2,
\tag{28}
$$

$$
h=\dot h_0+\alpha_0h_0,
\tag{29}
$$

其中，在二维环境中 $\mathcal P=\{x,y\}$，在三维环境中 $\mathcal P=\{x,y,z\}$；$\alpha_0\in\mathbb R_+$ 为常数，$r$ 为智能体的半径。我们考虑两种 CBF-QP 框架 [23]：

- **集中式 CBF：** 该框架构造一个包含所有智能体的 CBF 约束的集中式 QP，统一求解所有智能体的控制输入。此时，CBF 条件为

  $$
  \dot h+\alpha h\ge 0.
  \tag{30}
  $$

- **去中心化 CBF：** 该框架中，每个智能体自行计算其控制输入，但相邻智能体共同承担 CBF 条件，做法与文献 [23] 相同。令 $\dot x_{ij}=f_{ij}(x_{ij})+g_{ij,i}(x_{ij})u_i+g_{ij,j}(x_{ij})u_j$ 表示智能体对 $(i,j)$ 的联合动力学，其中 $f_{ij}$、$g_{ij,i}$ 和 $g_{ij,j}$ 可通过组合两者的动力学得到。于是，智能体 $i$ 的 QP 所用的约束为：

  $$
  \frac{\partial h}{\partial x_{ij}}g_{ij,i}(x_{ij})u_i
  \ge-\frac12\left(\alpha h(x_{ij})+\frac{\partial h}{\partial x_{ij}}f_{ij}(x_{ij})\right),
  \tag{31}
  $$

  智能体 $j$ 的 QP 所用的约束为：

  $$
  \frac{\partial h}{\partial x_{ij}}g_{ij,j}(x_{ij})u_j
  \ge-\frac12\left(\alpha h(x_{ij})+\frac{\partial h}{\partial x_{ij}}f_{ij}(x_{ij})\right),
  \tag{32}
  $$

  两条约束（31）与（32）相加，便得到 CBF 条件（30）。

对于集中式和去中心化两类方法，我们都分别取 $\alpha=1.0$ 和 $\alpha=0.1$，各设计两种基线。所得四种基线分别命名为 CBF1.0、CBF0.1、DecCBF1.0 和 DecCBF0.1。

<p class="paper-footnote" id="note-4"><strong>[4]</strong> 单积分器环境除外：仍使用式（28）中的 $h_0$，但将 $h$ 定义为 $h:=h_0$。</p>

<h2 id="results">VI. 数值实验：结果</h2>

我们首先开展仿真实验，检验所提方法的可扩展性、泛化能力和有效性。在所有实验中，智能体的初始位置和目标位置都从集合 $P_0=[0,l]^n$ 中均匀采样，其中区域宽度 $l>0$ 根据具体环境设定。智能体的密度可近似计算为 $N/l^n$。因此，$l$ 越小，智能体密度越高，避免碰撞也就越困难。

在所有实验中，我们都在含有 8 个智能体和 8 个障碍物的环境中训练各算法，二维环境取 $l=4$，三维环境取 $l=2$。

### A. 智能体数量增加时的表现

我们先在无障碍物的环境中开展实验，固定 $l$，将智能体数量 $N$ 从 8 增加到 1024，以检验当环境中智能体和目标的密度增至原来 100 倍以上时，各算法能否维持安全。SingleIntegrator 和 DoubleIntegrator 环境取 $l=8$，DubinsCar 环境取 $l=16$，两个三维环境均取 $l=4$。<sup><a href="#note-5">[5]</a></sup> 所得的成功率、安全率和到达率见图 6。

<figure class="paper-figure"><img src="files/figures/original-6.webp" alt="Figure 6" loading="lazy"></figure>

**图 6：** 固定区域宽度 $l$ 时，随着智能体数量增加，成功率（左）、安全率（中）和到达率（右）的变化。（a）二维环境；（b）三维环境。

**集中式方法难以扩展到更多智能体。** 不出所料，随着智能体数量增加，集中式方法（即 CBF1.0 和 CBF0.1）所需的计算时间越来越长。因此，受计算资源限制，我们在各个环境中都无法对超过 32 个智能体的情形测试 CBF1.0 和 CBF0.1。

**分散式 CBF 过于保守。** 当 $\alpha=0.1$ 时，分散式 CBF-QP 方法的安全表现与 GCBF+ 相当。然而，它比 GCBF+ 保守得多，牺牲了到达目标的能力；这一点从所有环境中的低到达率即可看出。当 $\alpha$ 取更大的值时，控制输入受限而出现饱和，使分散式 CBF-QP 方法无法维持较高的安全率。如果每个智能体都能在本地计算自己的控制输入，分散式 CBF 就可以扩展到大量智能体。但在我们的实验中，分散式控制器在单个计算节点上进行仿真，因此受该计算机的内存和算力限制。由于这一限制，我们无法开展超过 256 个智能体的实验。不过，到达率的下降趋势表明，随着环境中的智能体越来越密集，分散式 CBF-QP 方法会变得更加保守。

**在高相对阶动力学下，GCBFv0 难以维持安全。** GCBFv0 在 SingleIntegrator 环境中的表现与其他方法相当，但在其余所有动力学环境中的表现都急剧下降。这是因为 GCBFv0 在训练时依赖精确的、人工构造的安全控制不变集；对于存在控制约束的高相对阶动力学，这样的集合很难估计。对于 SingleIntegrator 等相对阶为 1 的环境，安全控制不变集很容易估计，可以直接取为不安全集的补集。然而，当动力学的相对阶较高且控制输入受限时，GCBFv0 所用的简单估计方法就会失效，造成安全率显著下降，成功率也随之下降。GCBFv0 安全性较差的另一个可能原因是，它在控制损失中使用了 $\pi_{\mathrm{nom}}$，因而不得不在安全和到达目标之间做出取舍（见注 6）。

**GCBF+ 在非线性动力学下表现良好。** 我们观察到，与采用线性动力学的环境（SingleIntegrator、DoubleIntegrator、LinearDrone）相比，所有方法在采用非线性动力学的环境（DubinsCar、CrazyflieDrone）中成功率都更低。在这些更具挑战性的环境中，GCBF+ 和其他方法的性能差距也更加明显。在 DubinsCar 环境中，GCBF+ 的成功率比 InforMARL 高 44%，比 GCBFv0 高 55%。在 CrazyflieDrone 环境中，GCBF+ 的成功率比 InforMARL 高 45%，比 GCBFv0 高 65%。因此，GCBF+ 的泛化能力优于基线算法，在非线性动力学环境中尤其如此。

**GCBF+ 的到达率比 InforMARL 下降得更快。** 尽管在较为密集的环境中，GCBF+ 的安全率高于所有基线方法，但其到达率随智能体数量的增加而下降；相比之下，InforMARL 在所有环境中的到达率始终接近 100%。下降的主要原因是，GCBF+ 算法着重保障安全，将活性要求（即到达目标）交给标称控制器，而标称控制器无法解除死锁。因此，随着密度增加，GCBF+ 到达率降低的一个可能原因在于，学习得到的控制器无法解除随密度增加而愈发频繁的死锁。另一方面，InforMARL 为到达目标设置了一个稀疏奖励项（式（24）），因而会倾向于学习一种能够解除死锁的控制器，代价是暂时偏离标称控制器并牺牲安全性；这一点从 InforMARL 安全率的显著下降中可以看出。

### B. 障碍物数量增加时的表现

在下一组仿真实验中，我们固定智能体数量 $N$ 和区域宽度 $l$，将障碍物数量从 0 增加到 128。在二维 DoubleIntegrator 环境中，我们考虑 $(N=256,l=16)$ 和 $(N=1024,l=32)$ 两种配置。障碍物为长方体，其边长从 $[0.1,0.5]$ 中均匀采样，每个智能体发出 32 条等间隔的 LiDAR（激光雷达）射线来探测障碍物。在三维 LinearDrone 环境中，我们考虑 $(N=256,l=8)$ 和 $(N=1024,l=12)$ 两种配置。障碍物为球体，其半径从 $[0.15,0.3]$ 中均匀采样，每个智能体发出 130 条等间隔的 LiDAR 射线来探测障碍物。

图 7 给出了所有情形的成功率、安全率和到达率。总体而言，我们观察到了与第 VI-A 节实验相似的趋势。在所有环境中，GCBF+ 的成功率均高于各基线方法。GCBF+ 只用 8 个智能体和 8 个障碍物进行训练，就能在有 256 个（以及 1024 个）智能体和 128 个障碍物的环境中取得超过 98% 的成功率。InforMARL 表现良好，但不及 GCBF+。其他基线方法的成功率远低于 GCBF+ 和 InforMARL。GCBFv0 因未考虑控制约束而表现不佳。分散式 CBF 在二维环境中表现不佳是因为过于保守，在三维环境中表现不佳则是因为控制输入受限而出现饱和。

<figure class="paper-figure"><img src="files/figures/original-7.webp" alt="Figure 7" loading="lazy"></figure>

**图 7：含障碍物环境中的表现。** 图中给出了一个二维环境（DoubleIntegrator）和一个三维环境（LinearDrone）在存在障碍物时的成功率（左）、安全率（中）和到达率（右）。在这些实验中，智能体数量和区域大小保持不变，障碍物数量逐步增加。第一组实验使用 256 个智能体，并与所有基线方法进行比较。第二组实验使用 1024 个智能体，仅对比 GCBF 和 InforMARL，因为受计算资源限制，我们无法用人工构造的 CBF-QP 对超过 256 个智能体的情形进行仿真。

### C. 对超参数的敏感性

接下来，我们在 DoubleIntegrator 环境中对所提方法开展敏感性分析，考察两个超参数 $\alpha$ 和 $T$ 的影响。参数 $\alpha$ 用于定义 CBF 的导数条件（21），$T$ 则用于给数据标注安全控制不变或不安全标签（见第 IV-C 节）。图 8 左侧给出了 $\alpha$ 从 $10^{-2}$ 变到 $10^2$ 时的成功率、到达率和安全率。结果表明，取 $\alpha=10^{-2}$ 会降低到达率，而取 $\alpha=10^2$ 会降低安全率。原因在于，$\alpha$ 非常小时，CBF 条件变得过于保守，导致到达目标的表现不佳；$\alpha$ 非常大时，CBF 条件允许系统以更快的速度接近不安全集，因而可能损害安全性。再加上控制输入受到约束，系统有可能违反安全要求。

值得注意的是，在 $\alpha\in[0.1,10]$ 这一相对较宽的范围内，GCBF+ 的表现变化不大。这意味着 GCBF+ 对较大范围内的 $\alpha$ 取值具有鲁棒性。

<figure class="paper-figure"><img src="files/figures/original-8.webp" alt="Figure 8" loading="lazy"></figure>

**图 8：** 左：GCBF+ 对 CBF 的 $\mathcal{K}$ 类函数参数 $\alpha$ 的敏感性。右：GCBF+ 对用于计算控制不变集 $\mathcal{S}_{c,i}$ 的预测时域 $T$ 的敏感性。

图 8 右侧分析了预测时域在 $T\in[4,64]$ 内变化时 GCBF+ 的表现；训练时用这一时域将数据标注为安全控制不变或不安全。当时域很短（$T=4$）时，对安全控制不变集的近似不够准确，导致安全率下降。当时域很长（$T=64$）时，算法变得过于保守，需要更长的训练时间才能收敛。在给定的固定训练步数下，所得控制器在保持 100% 安全率的同时，到达率为 98%。不过，从图中可以看出，GCBF+ 只在该参数取极端值时略显敏感，在常用范围 $T\in[8,32]$ 内几乎不受影响。

由于 InforMARL 在各基线方法中表现最好，我们也分析了它的敏感性。图 9 分析了 InforMARL 的表现对权重 $\lambda_{\mathrm{col}}$ 的敏感性，该权重决定强化学习奖励函数（27）中对碰撞的惩罚力度。可以看出，InforMARL 在 $\lambda_{\mathrm{col}}\in[1,10]$ 这一相对较窄的范围内表现良好。该权重偏小时，基于强化学习的方法会过于重视到达目标，牺牲安全性；该权重偏大时，方法又会过于重视系统的安全性，导致到达目标的表现不佳。

<figure class="paper-figure"><img src="files/figures/original-9.webp" alt="Figure 9" loading="lazy"></figure>

**图 9：** InforMARL 对式（27）中权重 $\lambda_{\mathrm{col}}$ 的敏感性。

这些实验表明，所提 GCBF+ 算法对关键超参数不如 InforMARL 敏感，因此无需精细调整这些参数就能取得理想结果。

<h2 id="hardware">VII. 硬件实验</h2>

为说明所提方法可应用于真实机器人系统，我们使用一组 Crazyflie（CF）2.1 无人机<sup><a href="#note-6">[6]</a></sup>开展了硬件实验。我们共进行了三组实验，具体内容见下文。硬件布置见图 10。实验采用 8 架 CF 无人机。我们使用两个 Crazyradio 与 CF 无人机通信，每个 Crazyradio 分配 4 架 CF 无人机。定位采用 Lighthouse 定位系统。<sup><a href="#note-7">[7]</a></sup> 在飞行区域的四个角各放置一个三脚架，其上安装 SteamVR Base Station 2.0 基站。<sup><a href="#note-8">[8]</a></sup>

<figure class="paper-figure"><img src="files/figures/original-10.webp" alt="Figure 10" loading="lazy"></figure>

**图 10：硬件实验布置。** （a）总体实验布置，包括地面机器人、CF 无人机和动作捕捉系统。（b）有移动障碍物的位置互换实验布置。充当移动障碍物的闯入无人机安装在三脚架上，以便随意移动。（c）跟踪移动平台并在其上降落的实验布置。

### A. 控制架构

图 11 概述了硬件控制架构。计算分为机载和机外两部分：机载计算在 CF 无人机的微控制器单元（MCU）上执行，机外计算在通过 Crazyradio 与 CF 无人机相连的笔记本电脑上执行。

机外计算在一台通过 Crazyradio 与 CF 无人机相连的笔记本电脑上进行。我们使用 ROS 2 软件包 `crazyswarm2` 与 Crazyflie 无人机通信，<sup><a href="#note-9">[9]</a></sup>从中接收完整的状态估计，并向其发送控制指令。我们用一个 ROS 2 节点以 50 Hz 的频率执行机外计算。

<figure class="paper-figure"><img src="files/figures/original-11.webp" alt="Figure 11" loading="lazy"></figure>

**图 11：** Crazyflie 无人机的硬件控制架构。

**任务专用逻辑。** 首先，利用状态估计为每架 CF 无人机计算符合任务要求的目标位置。在位置互换任务中，目标是静止的，不会变化。在对接任务中，我们将 TurtleBot 的位置作为目标位置。

**GCBF+ 控制器。** 接下来，GCBF+ 控制器利用目标位置和状态估计（位置和速度），计算每架 CF 无人机的目标加速度。该 GCBF+ 控制器使用双积分器动力学进行训练。

**理想动力学模型。** 为了跟踪 GCBF+ 算出的期望加速度，我们使用 `crazyswarm2` 中的 `cmd_full_state` 接口。<sup><a href="#note-10">[10]</a></sup> 不过，`cmd_full_state` 不仅需要加速度设定值，还需要完整的状态设定值（即还需要位置和速度）。为解决这个问题，我们对训练 GCBF+ 时使用的理想动力学模型（即双积分器）进行仿真，求出施加期望加速度一段时间 $\Delta t$ 后的位置和速度。在硬件实验中，我们取 $\Delta t=50\,\mathrm{ms}$。

我们不修改机载计算。如 Crazyflie 文档<sup><a href="#note-11">[11]</a></sup>所述，机载串级 PID 控制器以收到的完整状态设定值作为设定值。

### B. 实验结果

我们开展了以下三组硬件实验。

**位置互换。** 在本实验中，我们将 CF 无人机排列成一圈，目标是让每架无人机与圆周上正对面的无人机互换位置。实验最多使用 8 架无人机。这是一种典型的实验设置，用来展示算法在智能体相互作用频繁时维持安全的能力。无人机的飞行轨迹绘于图 12(a–b)。从图中可以看出，CF 无人机保持了所要求的安全距离，并在各自的目标位置安全降落。

**存在移动障碍物时的位置互换。** 在本实验中，我们在上一组实验的基础上加入一个移动障碍物。一名参与者在环境中随意移动该障碍物。受控的 CF 无人机事先并不知道该障碍物的运动路径。图 12(c–d) 表明，整个过程中始终能够维持安全。

**跟踪移动目标并降落。** 在本实验中，CF 无人机需要跟踪移动的地面车辆，并在其上降落。本实验不再使用简单的 LQR 控制器，而是用反步控制器作为标称控制器，以便跟踪加速度随时间变化的移动目标。我们使用 4 台 TurtleBot 3 移动机器人<sup><a href="#note-12">[12]</a></sup>作为移动目标，每台机器人顶部都装有可供 CF 无人机降落的平台。实验开始时，每台 TurtleBot 上放置一架 CF 无人机。无人机起飞后开始跟踪斜对面的移动目标，此时各台 TurtleBot 沿圆形轨迹行驶。从图 12(e–f) 可以看出，在这个不断变化的环境中，无人机既成功降落在移动目标上，又始终保持了彼此间的安全距离。这说明 GCBF+ 可以泛化到各种控制问题。

<figure class="paper-figure"><img src="files/figures/original-12.webp" alt="Figure 12" loading="lazy"></figure>

**图 12：硬件实验结果。** （a、c、e）由 GCBF+ 控制的 Crazyflie 无人机集群的分时序列图。（b、d、f）相应实验中各智能体与其他智能体及障碍物之间的最小距离。

**实验视频。** 数值实验和硬件实验的视频可在 [GCBF+ 项目网站](https://mit-realm.github.io/gcbfplus-website/)观看。

<p class="paper-footnote" id="note-5"><strong>[5]</strong> 与我们先前的工作 [28] 相比，此处在二维环境（8、16 对比 32）和三维环境（4 对比 16）中采用了更具挑战性（即更小）的 $l$ 值。</p>
<p class="paper-footnote" id="note-6"><strong>[6]</strong> <a href="https://www.bitcraze.io/products/crazyflie-2-1/">https://www.bitcraze.io/products/crazyflie-2-1/</a></p>
<p class="paper-footnote" id="note-7"><strong>[7]</strong> <a href="http://tinyurl.com/CFlighthouse">http://tinyurl.com/CFlighthouse</a></p>
<p class="paper-footnote" id="note-8"><strong>[8]</strong> <a href="http://tinyurl.com/lighthouseV2S">http://tinyurl.com/lighthouseV2S</a></p>
<p class="paper-footnote" id="note-9"><strong>[9]</strong> <a href="https://github.com/IMRCLab/crazyswarm2">https://github.com/IMRCLab/crazyswarm2</a></p>
<p class="paper-footnote" id="note-10"><strong>[10]</strong> <a href="http://tinyurl.com/CFcmdFullS">http://tinyurl.com/CFcmdFullS</a></p>
<p class="paper-footnote" id="note-11"><strong>[11]</strong> <a href="http://tinyurl.com/CFCasCadePID">http://tinyurl.com/CFCasCadePID</a></p>
<p class="paper-footnote" id="note-12"><strong>[12]</strong> <a href="https://www.turtlebot.com/turtlebot3/">https://www.turtlebot.com/turtlebot3/</a></p>

<h2 id="conclusion">VIII. 结论</h2>

本文引入了一类新的图控制障碍函数（GCBF），用以刻画大规模多智能体系统中智能体之间以及智能体与障碍物之间的避碰要求。我们提出了训练框架 GCBF+，利用图神经网络，仅凭局部观测就能学习候选 GCBF 和分布式控制策略。面向现实应用，该框架还可以使用激光雷达点云观测来替代障碍物的实际位置。数值实验表明，所提框架能够在密集的多智能体问题中实现较高的安全率，并且在由非线性动力学智能体组成的系统中优于基线方法。GCBF+ 只在 8 个智能体上训练，却能在拥有超过 1,000 个智能体的环境中实现 80% 以上的安全率，体现了其泛化能力和可扩展性。GCBF+ 的一个主要优点是，无须像基于强化学习（RL）的方法那样在安全与性能之间取舍。实物实验进一步证明了它在真实机器人系统中的适用性。

本研究还有一些局限。当前框架中的受控智能体之间没有协作，因而可能采取保守行为。在某些场景中，这也可能引发死锁，导致到达率降低；数值实验中也观察到了这一现象。我们正在研究如何设计高层规划器，以解除此类死锁并改善任务表现。与其他基于神经网络的控制策略一样，所提方法也难以给出关于正确性的形式化保证。具体而言，要通过对所学神经网络进行形式化验证，来证明所提算法始终能确保系统安全，即便并非不可能，也十分困难（有关神经网络验证问题的 NP 完全性，参见 [77] 的附录 1）。这为我们未来研究如何验证控制策略的正确性指明了方向。

<h2 id="references">参考文献</h2>

题名附中文译名，作者、出版信息和英文题名予以保留，便于检索。

\[1\] A. Dorri, S. S. Kanhere, and R. Jurdak, “Multi-agent systems: A survey,” IEEE Access, vol. 6, pp. 28 573–28 593, 2018.<br>
题名译文：多智能体系统综述

\[2\] B. Li and H. Ma, “Double-deck multi-agent pickup and delivery: Multi-robot rearrangement in large-scale warehouses,” IEEE Robotics and Automation Letters, vol. 8, no. 6, pp. 3701–3708, 2023.<br>
题名译文：双层多智能体取送：大规模仓库中的多机器人重排

\[3\] A. Kattepur, H. K. Rath, A. Simha, and A. Mukherjee, “Distributed optimization in multi-agent robotics for industry 4.0 warehouses,” in Proceedings of the 33rd Annual ACM Symposium on Applied Computing, 2018, pp. 808–815.<br>
题名译文：面向工业 4.0 仓库的多智能体机器人分布式优化

\[4\] L. M. Schmidt, J. Brosig, A. Plinge, B. M. Eskofier, and C. Mutschler, “An introduction to multi-agent reinforcement learning and review of its application to autonomous mobility,” in 2022 IEEE 25th International Conference on Intelligent Transportation Systems (ITSC). IEEE, 2022, pp. 1342–1349.<br>
题名译文：多智能体强化学习导论及其在自主出行中的应用综述

\[5\] P. Palanisamy, “Multi-agent connected autonomous driving using deep reinforcement learning,” in 2020 International Joint Conference on Neural Networks (IJCNN). IEEE, 2020, pp. 1–7.<br>
题名译文：使用深度强化学习实现多智能体网联自动驾驶

\[6\] M. Zhou, J. Luo, J. Villella, Y. Yang, D. Rusu, J. Miao, W. Zhang, M. Alban, I. Fadakar, Z. Chen et al., “Smarts: An open-source scalable multi-agent rl training school for autonomous driving,” in Conference on Robot Learning. PMLR, 2021, pp. 264–285.<br>
题名译文：SMARTS：用于自动驾驶的开源可扩展多智能体强化学习训练平台

\[7\] S. Zhang, Y. Xiu, G. Qu, and C. Fan, “Compositional neural certificates for networked dynamical systems,” in Learning for Dynamics and Control Conference. PMLR, 2023, pp. 272–285.<br>
题名译文：面向网络化动力系统的组合式神经证书

\[8\] Y. Tian, K. Liu, K. Ok, L. Tran, D. Allen, N. Roy, and J. P. How, “Search and rescue under the forest canopy using multiple uavs,” The International Journal of Robotics Research, vol. 39, no. 10-11, pp. 1201–1221, 2020.<br>
题名译文：利用多架无人机在森林冠层下开展搜救

\[9\] K. A. Ghamry, M. A. Kamel, and Y. Zhang, “Multiple uavs in forest fire fighting mission using particle swarm optimization,” in 2017 International Conference on Unmanned Aircraft Systems (ICUAS). IEEE, 2017, pp. 1404–1409.<br>
题名译文：利用粒子群优化执行森林灭火任务的多无人机系统

\[10\] C. Ju, J. Kim, J. Seol, and H. I. Son, “A review on multirobot systems in agriculture,” Computers and Electronics in Agriculture, vol. 202, p. 107336, 2022.<br>
题名译文：农业多机器人系统综述

\[11\] J. Chen, J. Li, C. Fan, and B. C. Williams, “Scalable and safe multi-agent motion planning with nonlinear dynamics and bounded disturbances,” in Proceedings of the AAAI Conference on Artificial Intelligence, vol. 35, 2021, pp. 11 237–11 245.<br>
题名译文：具有非线性动力学和有界扰动的可扩展安全多智能体运动规划

\[12\] R. J. Afonso, M. R. Maximo, and R. K. Galvão, “Task allocation and trajectory planning for multiple agents in the presence of obstacle and connectivity constraints with mixed-integer linear programming,” International Journal of Robust and Nonlinear Control, vol. 30, no. 14, pp. 5464–5491, 2020.<br>
题名译文：用混合整数线性规划在障碍与连通性约束下进行多智能体任务分配和轨迹规划

\[13\] J. Netter, G. P. Kontoudis, and K. G. Vamvoudakis, “Bounded rational rrt-qx: Multi-agent motion planning in dynamic human-like environments using cognitive hierarchy and q-learning,” in 2021 60th IEEE Conference on Decision and Control (CDC). IEEE, 2021, pp. 3597–3602.<br>
题名译文：有限理性的 RRT-QX：在动态类人环境中使用认知层级和 Q 学习进行多智能体运动规划

\[14\] A. D. Saravanos, Y. Aoyama, H. Zhu, and E. A. Theodorou, “Distributed differential dynamic programming architectures for large-scale multi-agent control,” IEEE Transactions on Robotics, vol. 39, no. 6, pp. 4387–4407, 2023.<br>
题名译文：面向大规模多智能体控制的分布式微分动态规划架构

\[15\] K. Garg, S. Zhang, O. So, C. Dawson, and C. Fan, “Learning safe control for multi-robot systems: Methods, verification, and open challenges,” 2023, arXiv:2311.13714.<br>
题名译文：多机器人系统安全控制的学习：方法、验证与开放挑战

\[16\] C. Yu, A. Velu, E. Vinitsky, J. Gao, Y. Wang, A. Bayen, and Y. Wu, “The surprising effectiveness of ppo in cooperative multi-agent games,” Advances in Neural Information Processing Systems, vol. 35, pp. 24 611– 24 624, 2022.<br>
题名译文：PPO 在合作式多智能体博弈中的显著成效

\[17\] A. D. Ames, S. Coogan, M. Egerstedt, G. Notomista, K. Sreenath, and P. Tabuada, “Control barrier functions: Theory and applications,” in 2019 18th European Control Conference (ECC). IEEE, 2019, pp. 3420–3431.<br>
题名译文：控制障碍函数：理论与应用

\[18\] A. D. Ames, X. Xu, J. W. Grizzle, and P. Tabuada, “Control barrier function based quadratic programs for safety critical systems,” IEEE Transactions on Automatic Control, vol. 62, no. 8, pp. 3861–3876, 2017.<br>
题名译文：用于安全关键系统的基于控制障碍函数的二次规划

\[19\] P. Glotfelter, J. Cortés, and M. Egerstedt, “Nonsmooth barrier functions with applications to multi-robot systems,” IEEE Control Systems Letters, vol. 1, no. 2, pp. 310–315, 2017.<br>
题名译文：非光滑障碍函数及其在多机器人系统中的应用

\[20\] M. Jankovic and M. Santillo, “Collision avoidance and liveness of multi-agent systems with cbf-based controllers,” in 2021 60th IEEE Conference on Decision and Control (CDC). IEEE, 2021, pp. 6822–6828.<br>
题名译文：使用基于 CBF 的控制器实现多智能体系统的避碰与活性

\[21\] R. Cheng, M. J. Khojasteh, A. D. Ames, and J. W. Burdick, “Safe multi-agent interaction through robust control barrier functions with learned uncertainties,” in 2020 59th IEEE Conference on Decision and Control (CDC). IEEE, 2020, pp. 777–783.<br>
题名译文：使用结合学习所得不确定性的鲁棒控制障碍函数实现多智能体安全交互

\[22\] K. Garg and D. Panagou, “Robust control barrier and control lyapunov functions with fixed-time convergence guarantees,” in 2021 American Control Conference (ACC). IEEE, 2021, pp. 2292–2297.<br>
题名译文：具有固定时间收敛保证的鲁棒控制障碍函数和控制李雅普诺夫函数

\[23\] L. Wang, A. D. Ames, and M. Egerstedt, “Safety barrier certificates for collisions-free multirobot systems,” IEEE Transactions on Robotics, vol. 33, no. 3, pp. 661–674, 2017.<br>
题名译文：用于多机器人系统无碰撞运行的安全障碍证书

\[24\] D. R. Agrawal and D. Panagou, “Safe control synthesis via input constrained control barrier functions,” in 2021 60th IEEE Conference on Decision and Control (CDC). IEEE, 2021, pp. 6113–6118.<br>
题名译文：通过输入受约束的控制障碍函数进行安全控制综合

\[25\] Y. Chen, M. Jankovic, M. Santillo, and A. D. Ames, “Backup control barrier functions: Formulation and comparative study,” in 2021 60th IEEE Conference on Decision and Control (CDC). IEEE, 2021, pp. 6835–6841.<br>
题名译文：后备控制障碍函数：问题表述与比较研究

\[26\] J. Breeden and D. Panagou, “High relative degree control barrier functions under input constraints,” in 2021 60th IEEE Conference on Decision and Control (CDC). IEEE, 2021, pp. 6119–6124.<br>
题名译文：输入受约束时的高相对阶控制障碍函数

\[27\] Y. Chen, A. Singletary, and A. D. Ames, “Guaranteed obstacle avoidance for multi-robot operations with limited actuation: A control barrier function approach,” IEEE Control Systems Letters, vol. 5, no. 1, pp. 127–132, 2020.<br>
题名译文：执行器受限的多机器人作业中的有保证避障：一种控制障碍函数方法

\[28\] S. Zhang, K. Garg, and C. Fan, “Neural graph control barrier functions guided distributed collision-avoidance multi-agent control,” in 7th Annual Conference on Robot Learning, 2023.<br>
题名译文：神经图控制障碍函数引导的分布式多智能体避碰控制

\[29\] S. Nayak, K. Choi, W. Ding, S. Dolan, K. Gopalakrishnan, and H. Balakrishnan, “Scalable multi-agent reinforcement learning through intelligent information aggregation,” in International Conference on Machine Learning. PMLR, 2023, pp. 25 817–25 833.<br>
题名译文：利用智能信息聚合实现可扩展的多智能体强化学习

\[30\] H. Ma, D. Harabor, P. J. Stuckey, J. Li, and S. Koenig, “Searching with consistent prioritization for multi-agent path finding,” in Proceedings of the AAAI Conference on Artificial Intelligence, vol. 33, no. 01, 2019, pp. 7643–7650.<br>
题名译文：采用一致优先级的多智能体路径搜索

\[31\] G. Sharon, R. Stern, A. Felner, and N. R. Sturtevant, “Conflict-based search for optimal multi-agent pathfinding,” Artificial Intelligence, vol. 219, pp. 40–66, 2015.<br>
题名译文：用于最优多智能体路径搜索的基于冲突的搜索算法

\[32\] S. H. Arul and D. Manocha, “V-rvo: Decentralized multi-agent collision avoidance using voronoi diagrams and reciprocal velocity obstacles,” in 2021 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2021, pp. 8097–8104.<br>
题名译文：V-RVO：利用 Voronoi 图和互惠速度障碍进行去中心化多智能体避碰

\[33\] L. Zheng, J. Yang, H. Cai, M. Zhou, W. Zhang, J. Wang, and Y. Yu, “Magent: A many-agent reinforcement learning platform for artificial collective intelligence,” in Proceedings of the AAAI Conference on Artificial Intelligence, vol. 32, no. 1, 2018.<br>
题名译文：MAgent：面向人工集体智能的大规模多智能体强化学习平台

\[34\] S. Prajna, A. Papachristodoulou, and P. A. Parrilo, “Introducing sostools: A general purpose sum of squares programming solver,” in Proceedings of the 41st IEEE Conference on Decision and Control, 2002., vol. 1. IEEE, 2002, pp. 741–746.<br>
题名译文：SOSTOOLS 简介：通用平方和规划求解器

\[35\] X. Xu, J. W. Grizzle, P. Tabuada, and A. D. Ames, “Correctness guarantees for the composition of lane keeping and adaptive cruise control,” IEEE Transactions on Automation Science and Engineering, vol. 15, no. 3, pp. 1216–1229, 2017.<br>
题名译文：车道保持与自适应巡航控制组合的正确性保证

\[36\] M. Srinivasan, M. Abate, G. Nilsson, and S. Coogan, “Extent-compatible control barrier functions,” Systems & Control Letters, vol. 150, p. 104895, 2021.<br>
题名译文：兼顾对象空间范围的控制障碍函数

\[37\] P. Zhao, R. Ghabcheloo, Y. Cheng, H. Abdi, and N. Hovakimyan, “Convex synthesis of control barrier functions under input constraints,” IEEE Control Systems Letters, 2023.<br>
题名译文：输入约束下控制障碍函数的凸综合

\[38\] A. A. Ahmadi and A. Majumdar, “Some applications of polynomial optimization in operations research and real-time decision making,” Optimization Letters, vol. 10, pp. 709–729, 2016.<br>
题名译文：多项式优化在运筹学和实时决策中的若干应用

\[39\] Z. Cai, H. Cao, W. Lu, L. Zhang, and H. Xiong, “Safe multi-agent reinforcement learning through decentralized multiple control barrier functions,” arXiv preprint arXiv:2103.12553, 2021.<br>
题名译文：通过去中心化的多个控制障碍函数实现安全多智能体强化学习

\[40\] Z. Qin, K. Zhang, Y. Chen, J. Chen, and C. Fan, “Learning safe multi-agent control with decentralized neural barrier certificates,” in International Conference on Learning Representations, 2021. [Online]. Available: https://openreview.net/forum?id=P6_q1BRxY8Q<br>
题名译文：用去中心化神经障碍证书学习安全多智能体控制

\[41\] C. Dawson, S. Gao, and C. Fan, “Safe control with learned certificates: A survey of neural lyapunov, barrier, and contraction methods for robotics and control,” IEEE Transactions on Robotics, 2023.<br>
题名译文：使用学习所得证书实现安全控制：机器人学和控制中的神经李雅普诺夫、障碍及收缩方法综述

\[42\] C. Dawson, Z. Qin, S. Gao, and C. Fan, “Safe nonlinear control using robust neural lyapunov-barrier functions,” in Conference on Robot Learning. PMLR, 2022, pp. 1724–1735.<br>
题名译文：使用鲁棒神经李雅普诺夫–障碍函数实现安全非线性控制

\[43\] Z. Qin, D. Sun, and C. Fan, “Sablas: Learning safe control for black-box dynamical systems,” IEEE Robotics and Automation Letters, vol. 7, no. 2, pp. 1928–1935, 2022.<br>
题名译文：SABLAS：学习黑箱动力系统的安全控制

\[44\] W. Zhao, T. He, and C. Liu, “Model-free safe control for zero-violation reinforcement learning,” in 5th Annual Conference on Robot Learning, 2021.<br>
题名译文：用于零违规强化学习的无模型安全控制

\[45\] O. So, Z. Serlin, M. Mann, J. Gonzales, K. Rutledge, N. Roy, and C. Fan, “How to train your neural control barrier function: Learning safety filters for complex input-constrained systems,” arXiv preprint arXiv:2310.15478, 2023.<br>
题名译文：如何训练神经控制障碍函数：为复杂输入受限系统学习安全滤波器

\[46\] Y. Meng, Z. Qin, and C. Fan, “Reactive and safe road user simulations using neural barrier certificates,” in 2021 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2021, pp. 6299–6306.<br>
题名译文：用神经障碍证书仿真具有反应性且安全的道路使用者

\[47\] J. Dinneweth, A. Boubezoul, R. Mandiau, and S. Espié, “Multi-agent reinforcement learning for autonomous vehicles: a survey,” Autonomous Intelligent Systems, vol. 2, no. 1, p. 27, 2022.<br>
题名译文：面向自动驾驶车辆的多智能体强化学习综述

\[48\] W. Zhang, O. Bastani, and V. Kumar, “Mamps: Safe multi-agent reinforcement learning via model predictive shielding,” arXiv preprint arXiv:1910.12639, 2019.<br>
题名译文：MAMPS：利用模型预测屏蔽实现安全多智能体强化学习

\[49\] H. Qie, D. Shi, T. Shen, X. Xu, Y. Li, and L. Wang, “Joint optimization of multi-uav target assignment and path planning based on multi-agent reinforcement learning,” IEEE access, vol. 7, pp. 146 264–146 272, 2019.<br>
题名译文：基于多智能体强化学习的多无人机目标分配与路径规划联合优化

\[50\] M. Everett, Y. F. Chen, and J. P. How, “Motion planning among dynamic, decision-making agents with deep reinforcement learning,” in 2018 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2018, pp. 3052–3059.<br>
题名译文：利用深度强化学习在动态且能自主决策的智能体之间进行运动规划

\[51\] X. Xiao, B. Liu, G. Warnell, and P. Stone, “Motion planning and control for mobile robot navigation using machine learning: a survey,” Autonomous Robots, vol. 46, no. 5, pp. 569–597, 2022.<br>
题名译文：基于机器学习的移动机器人导航运动规划与控制综述

\[52\] Z. Dai, T. Zhou, K. Shao, D. H. Mguni, B. Wang, and H. Jianye, “Socially-attentive policy optimization in multi-agent self-driving system,” in Conference on Robot Learning. PMLR, 2023, pp. 946–955.<br>
题名译文：多智能体自动驾驶系统中具有社交注意力的策略优化

\[53\] X. Pan, M. Liu, F. Zhong, Y. Yang, S.-C. Zhu, and Y. Wang, “Mate: Benchmarking multi-agent reinforcement learning in distributed target coverage control,” Advances in Neural Information Processing Systems, vol. 35, pp. 27 862–27 879, 2022.<br>
题名译文：MATE：分布式目标覆盖控制中的多智能体强化学习基准测试

\[54\] B. Wang, J. Xie, and N. Atanasov, “Darl1n: Distributed multi-agent reinforcement learning with one-hop neighbors,” in 2022 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2022, pp. 9003–9010.<br>
题名译文：DARL1N：仅使用一跳邻居的分布式多智能体强化学习

\[55\] Y. Wang, M. Damani, P. Wang, Y. Cao, and G. Sartoretti, “Distributed reinforcement learning for robot teams: a review,” Current Robotics Reports, vol. 3, no. 4, pp. 239–257, 2022.<br>
题名译文：机器人团队的分布式强化学习综述

\[56\] C. Yu, H. Yu, and S. Gao, “Learning control admissibility models with graph neural networks for multi-agent navigation,” in Conference on Robot Learning. PMLR, 2023, pp. 934–945.<br>
题名译文：用图神经网络学习多智能体导航的控制可容许性模型

\[57\] E. Tolstaya, J. Paulos, V. Kumar, and A. Ribeiro, “Multi-robot coverage and exploration using spatial graph neural networks,” in 2021 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2021, pp. 8944–8950.<br>
题名译文：使用空间图神经网络进行多机器人覆盖与探索

\[58\] J. Blumenkamp, S. Morad, J. Gielis, Q. Li, and A. Prorok, “A framework for real-world multi-robot systems running decentralized gnn-based policies,” in 2022 International Conference on Robotics and Automation (ICRA). IEEE, 2022, pp. 8772–8778.<br>
题名译文：用于在真实多机器人系统上运行基于 GNN 的去中心化策略的框架

\[59\] X. Jia, L. Sun, H. Zhao, M. Tomizuka, and W. Zhan, “Multi-agent trajectory prediction by combining egocentric and allocentric views,” in Conference on Robot Learning. PMLR, 2022, pp. 1434–1443.<br>
题名译文：结合自我中心和外部参照视角预测多智能体轨迹

\[60\] X. Ji, H. Li, Z. Pan, X. Gao, and C. Tu, “Decentralized, unlabeled multi-agent navigation in obstacle-rich environments using graph neural networks,” in 2021 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2021, pp. 8936–8943.<br>
题名译文：用图神经网络在障碍物密集环境中进行去中心化、无标签的多智能体导航

\[61\] C. Yu and S. Gao, “Reducing collision checking for sampling-based motion planning using graph neural networks,” Advances in Neural Information Processing Systems, vol. 34, pp. 4274–4289, 2021.<br>
题名译文：利用图神经网络减少基于采样的运动规划中的碰撞检查

\[62\] Q. Li, F. Gama, A. Ribeiro, and A. Prorok, “Graph neural networks for decentralized multi-robot path planning,” in 2020 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2020, pp. 11 785–11 792.<br>
题名译文：用于去中心化多机器人路径规划的图神经网络

\[63\] Y. Li, C. Gu, T. Dullien, O. Vinyals, and P. Kohli, “Graph matching networks for learning the similarity of graph structured objects,” in International Conference on Machine Learning. PMLR, 2019, pp. 3835–3845.<br>
题名译文：用于学习图结构对象相似性的图匹配网络

\[64\] F. Blanchini, “Set invariance in control,” Automatica, vol. 35, no. 11, pp. 1747–1767, 1999.<br>
题名译文：控制中的集合不变性

\[65\] M. A. Pereira, A. D. Saravanos, O. So, and E. A. Theodorou, “Decentralized safe multi-agent stochastic optimal control using deep FBSDEs and ADMM,” in Robotics: Science and Systems, 2022.<br>
题名译文：使用深度前向–后向随机微分方程和 ADMM 的去中心化安全多智能体随机最优控制

\[66\] Y. Li, D. Tarlow, M. Brockschmidt, and R. Zemel, “Gated graph sequence neural networks,” arXiv preprint arXiv:1511.05493, 2015.<br>
题名译文：门控图序列神经网络

\[67\] I. M. Mitchell, “The flexible, extensible and efficient toolbox of level set methods,” Journal of Scientific Computing, vol. 35, pp. 300–329, 2008.<br>
题名译文：灵活、可扩展且高效的水平集方法工具箱

\[68\] K.-C. Hsu, V. Rubies-Royo, C. Tomlin, and J. F. Fisac, “Safety and Liveness Guarantees through Reach-Avoid Reinforcement Learning,” in Proceedings of Robotics: Science and Systems, Virtual, July 2021.<br>
题名译文：通过可达–规避强化学习实现安全性与活性保证

\[69\] J. F. Fisac, N. F. Lugovoy, V. Rubies-Royo, S. Ghosh, and C. J. Tomlin, “Bridging hamilton-jacobi safety analysis and reinforcement learning,” in 2019 International Conference on Robotics and Automation (ICRA). IEEE, 2019, pp. 8550–8556.<br>
题名译文：连接哈密顿–雅可比安全分析与强化学习

\[70\] L. Schäfer, F. Gruber, and M. Althoff, “Scalable computation of robust control invariant sets of nonlinear systems,” IEEE Transactions on Automatic Control, 2023.<br>
题名译文：非线性系统鲁棒控制不变集的可扩展计算

\[71\] C. Dawson, B. Lowenkamp, D. Goff, and C. Fan, “Learning safe, generalizable perception-based hybrid control with certificates,” IEEE Robotics and Automation Letters, vol. 7, no. 2, pp. 1904–1911, 2022.<br>
题名译文：用证书学习安全、可泛化的基于感知的混合控制

\[72\] D. P. Kingma and J. Ba, “Adam: A method for stochastic optimization,” arXiv preprint arXiv:1412.6980, 2014.<br>
题名译文：Adam：一种随机优化方法

\[73\] S. H. Semnani, H. Liu, M. Everett, A. De Ruiter, and J. P. How, “Multiagent motion planning for dense and dynamic environments via deep reinforcement learning,” IEEE Robotics and Automation Letters, vol. 5, no. 2, pp. 3221–3226, 2020.<br>
题名译文：利用深度强化学习在密集动态环境中进行多智能体运动规划

\[74\] Y. F. Chen, M. Liu, M. Everett, and J. P. How, “Decentralized non-communicating multi-agent collision avoidance with deep reinforcement learning,” in 2017 IEEE International Conference on Robotics and Automation. IEEE, 2017, pp. 285–292.<br>
题名译文：使用深度强化学习实现去中心化、无通信的多智能体避碰

\[75\] Q. Nguyen and K. Sreenath, “Exponential control barrier functions for enforcing high relative-degree safety-critical constraints,” in 2016 American Control Conference (ACC). IEEE, 2016, pp. 322–328.<br>
题名译文：用于施加高相对阶安全关键约束的指数控制障碍函数

\[76\] W. Xiao and C. Belta, “Control barrier functions for systems with high relative degree,” in 2019 IEEE 58th conference on decision and control (CDC). IEEE, 2019, pp. 474–479.<br>
题名译文：高相对阶系统的控制障碍函数

\[77\] G. Katz, C. Barrett, D. L. Dill, K. Julian, and M. J. Kochenderfer, “Reluplex: An efficient smt solver for verifying deep neural networks,” in Computer Aided Verification: 29th International Conference, CAV 2017, Heidelberg, Germany, July 24-28, 2017, Proceedings, Part I 30. Springer, 2017, pp. 97–117.<br>
题名译文：Reluplex：用于验证深度神经网络的高效 SMT 求解器

\[78\] L. Lindemann, H. Hu, A. Robey, H. Zhang, D. Dimarogonas, S. Tu, and N. Matni, “Learning hybrid control barrier functions from data,” in Conference on Robot Learning. PMLR, 2021, pp. 1351–1370.<br>
题名译文：从数据中学习混合控制障碍函数

\[79\] H. K. Khalil, “Nonlinear systems third edition,” Patience Hall, vol. 115, 2002.<br>
题名译文：《非线性系统》（第三版）

\[80\] C. Budaciu, N. Botezatu, M. Kloetzer, and A. Burlacu, “On the evaluation of the crazyflie modular quadcopter system,” in 2019 24th IEEE International Conference on Emerging Technologies and Factory Automation (ETFA). IEEE, 2019, pp. 1189–1195.<br>
题名译文：Crazyflie 模块化四旋翼系统的评估

<h2 id="appendix-a">附录 A：注 1 中论断的证明</h2>

对任意 $i\in\mathcal V_a$，根据 $M$ 的定义和节点位置的连续性，在不发生碰撞的情况下，邻居指标集 $\mathcal N_i$ 只有在距离为 $R$ 时才可能发生变化。为说明这一点，我们考虑以下三种情形。

**情形 1：** $\tilde{\mathcal N}_i<M$，即邻居数小于 $M$。此时 $\mathcal N_i=\tilde{\mathcal N}_i$，因此，当节点 $j$ 进入或离开感知半径 $R$ 时，就会加入或移出 $\mathcal N_i=\tilde{\mathcal N}_i$。

**情形 2：** $\tilde{\mathcal N}_i>M$，即邻居数大于 $M$。此时，智能体 $i$ 在感知半径 $R$ 内有超过 $M-1$ 个邻居；根据 $M$ 的定义，这意味着多智能体系统不安全。

**情形 3：** $\tilde{\mathcal N}_i=M$，即邻居数为 $M$。此时，若有一个邻居加入 $\tilde{\mathcal N}_i$ 而没有任何其他智能体离开集合 $\tilde{\mathcal N}_i$，则转为情形 2，多智能体系统不安全。若节点 $j$ 被移出且没有其他邻居加入 $\tilde{\mathcal N}_i$，则这一变化发生在 $j$ 离开感知半径 $R$ 时。最后，若节点 $j$ 被移出的同时节点 $k$ 被加入，且集合大小 $|\mathcal N_i|=M$ 不变，则由位置动力学的连续性可知，存在一个时刻 $t$，两个节点到 $p_i$ 的距离都等于 $R$。但这意味着 $|\mathcal N_i|=M+1$，由情形 2 可知，多智能体系统不安全。

因此，在不发生碰撞的情况下，邻居指标集 $\mathcal N_i$ 只有在距离为 $R$ 时才可能发生变化。

<h2 id="appendix-b">附录 B：定理 1 的证明</h2>

在开始证明之前，我们先陈述下列引理，该引理引自文献 [78]。

**引理 1。** 设 $h:\mathbb R\to\mathbb R$ 为连续可微函数，$\alpha$ 为扩展 $\mathcal K_\infty$ 类函数。若 $h(0)\ge 0$，且对某个 $T\in\mathbb R_+$ 有

$$
\dot h(t)+\alpha\bigl(h(t)\bigr)\ge 0,\qquad \forall t\in[0,T],
\tag{33}
$$

则 $h(T)\ge 0$。

**证明：** 初值为 $v(0)=h(0)\ge 0$、动力学为 $\dot v(t)=-\alpha(v(t))$ 的标量系统具有唯一解 $v(t)$，且对所有 $t\ge 0$ 均有 $v(t)\ge 0$ [79，引理 4.4]。利用比较引理 [79，引理 3.4]，由 $h(0)=v(0)$ 和式（33）可知，对所有 $t\in[0,T]$，均有 $h(t)\ge v(t)\ge 0$。

现在我们可以证明定理 1。

**证明：** 考虑任意 $i\in\mathcal V_a$。我们首先证明，对所有 $t\ge 0$，均有 $\bar x_{\mathcal N_i}(t)\in\mathcal C_h$。对 $k\in\mathbb N$ 定义 $t_k$，其中 $t_0=0$，使得对所有 $i$，$\mathcal N_i$ 在时间区间 $[t_k,t_{k+1})$ 上保持不变，<sup><a href="#note-13">[13]</a></sup> 即

$$
 t_k:=\inf\{t>t_{k-1}\mid\exists i:\mathcal N_i(t)\ne\mathcal N_i(t_k)\},\qquad k\ge 1.
\tag{34}
$$

对于每个这样的区间 $[t_k,t_{k+1})$，假设 $h(\bar x_{\mathcal N_i}(t_k))\ge 0$。将引理 1 用于函数 $t\mapsto h(\bar x_{\mathcal N_i}(t))$，再结合式（5），可得

$$
 h(\bar x_{\mathcal N_i}(t))\ge 0,\qquad \forall t\in[t_k,t_{k+1}).
\tag{35}
$$

由于这对所有 $i\in\mathcal V_a$ 都成立，因此有

$$
\bar x(t_k)\in\mathcal C_N\subset\mathcal S_N\ \Longrightarrow\ \bar x(t)\in\mathcal C_N\subset\mathcal S_N,\qquad \forall t\in[t_k,t_{k+1}).
\tag{36}
$$

对于邻域保持不变的任意智能体 $i\in\mathcal V_a$，由 $h$ 的连续性可得 $h(t_{k+1})\ge 0$。另一方面，若某个智能体 $i$ 的邻域 $\mathcal N_i$ 在 $t_{k+1}$ 发生变化，由于 $\bar x$ 在区间 $[t_k,t_{k+1})$ 内是安全的，根据注 1，这一变化必定发生在该邻居节点距 $p_i$ 至少为 $R_{\mathrm{small}}$ 时。于是，由式（35）和式（9）可知，此时也有 $h(t_{k+1})\ge 0$。

由于 $h(\bar x_{\mathcal N_i}(0))\ge 0$，运用归纳法可知，对所有 $t\ge 0$，均有 $h(\bar x_{\mathcal N_i}(t))\ge 0$，从而 $\bar x_{\mathcal N_i}(t)\in\mathcal C_i$。由于这对所有 $i\in\mathcal V_a$ 都成立，根据 $\mathcal C_N$ 的定义，对所有 $t\ge 0$，均有 $\bar x\in\mathcal C_N\subset\mathcal S_N$。

<p class="paper-footnote" id="note-13"><strong>[13]</strong> 由于控制输入是光滑的，不可能出现芝诺行为。</p>

<h2 id="appendix-c">附录 C：实验环境</h2>

下面详细介绍各个实验环境。

### SingleIntegrator（单积分器）

我们以单积分器动力学作为基础环境，用于验证各基线方法的正确性，并展示在控制输入不受限制时各方法的表现。动力学方程为 $\dot{x}_i=v_i$，其中 $x_i=[p_i^x,p_i^y]^\top\in\mathbb{R}^2$ 是第 $i$ 个智能体的位置，$v_i=[v_i^x,v_i^y]^\top$ 是其速度。在该环境中，我们以 $e_{ij}=x_j-x_i$ 作为边信息。训练 InforMARL 时，我们采用以下奖励函数权重：

$$
\lambda_{\mathrm{nom}}=0.1,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=5.0.
\tag{37}
$$

### DoubleIntegrator（双积分器）

在该环境中，我们采用双积分器动力学。智能体 $i$ 的状态为 $x_i=[p_i^x,p_i^y,v_i^x,v_i^y]^\top$，其中 $[p_i^x,p_i^y]^\top$ 是智能体的位置，$[v_i^x,v_i^y]^\top$ 是其速度。智能体 $i$ 的动作为 $u_i=[a_i^x,a_i^y]^\top$，即加速度。动力学方程为：

$$
\dot{x}_i=[v_i^x,v_i^y,a_i^x,a_i^y]^\top.
\tag{38}
$$

仿真时间步长为 $\delta t=0.03$。在该环境中，我们以 $e_{ij}=x_j-x_i$ 作为边信息。在无障碍物的情况下，我们采用以下奖励函数权重训练 InforMARL：

$$
\lambda_{\mathrm{nom}}=0.1,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=2.0.
\tag{39}
$$

在有障碍物的情况下，则采用以下奖励函数权重：

$$
\lambda_{\mathrm{nom}}=0.1,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=5.0.
\tag{40}
$$

对于手工构造的 CBF，我们取 $\alpha_0=10$。

### DubinsCar（Dubins 车）

在该环境中，我们采用标准的 Dubins 车模型。智能体 $i$ 的状态为 $x_i=[p_i^x,p_i^y,\theta_i,v_i]^\top$，其中 $[p_i^x,p_i^y]^\top$ 是智能体的位置，$\theta_i$ 是航向角，$v_i$ 是速率。智能体 $i$ 的动作为 $u_i=[\omega_i,a_i]^\top$，包括角速度和纵向加速度。动力学方程为：

$$
\dot{x}_i=[v_i\cos(\theta_i),v_i\sin(\theta_i),\omega_i,a_i]^\top.
\tag{41}
$$

仿真时间步长为 $\delta t=0.03$。我们以 $e_{ij}=e_j(x_j)-e_i(x_i)$ 作为边信息，其中 $e_i(x_i)=[p_i^x,p_i^y,v_i\cos(\theta_i),v_i\sin(\theta_i)]^\top$。训练 InforMARL 时，我们采用以下奖励函数权重：

$$
\lambda_{\mathrm{nom}}=0.1,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=1.0.
\tag{42}
$$

对于手工构造的 CBF，我们取 $\alpha_0=5$。

### LinearDrone（线性无人机）

在实验中，我们采用线性化的无人机模型。智能体 $i$ 的状态为 $x_i=[p_i^x,p_i^y,p_i^z,v_i^x,v_i^y,v_i^z]^\top$，其中 $[p_i^x,p_i^y,p_i^z]^\top$ 是三维位置，$[v_i^x,v_i^y,v_i^z]^\top$ 是三维速度。控制输入为 $u_i=[a_i^x,a_i^y,a_i^z]^\top$，动力学方程为：

$$
\dot{x}_i=
\begin{bmatrix}
v_i^x\\
v_i^y\\
v_i^z\\
-1.1v_i^x+1.1a_i^x\\
-1.1v_i^y+1.1a_i^y\\
-6v_i^z+6a_i^z
\end{bmatrix}.
\tag{43}
$$

仿真时间步长为 $\delta t=0.03$。我们以 $e_{ij}=x_j-x_i$ 作为边信息。训练 InforMARL 时，我们采用以下奖励函数权重：

$$
\lambda_{\mathrm{nom}}=1.0,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=1.0.
\tag{44}
$$

对于手工构造的 CBF，我们取 $\alpha_0=3$。

### CrazyflieDrone（Crazyflie 无人机）

GCBF 的优势之一是它不依赖特定模型。为了说明 GCBF 同样适用于其他更贴近实际的动力学模型，我们在 Crazyflie 动力学模型上测试了 GCBF。文献 [80] 给出了六自由度四旋翼的动力学，其中 $x\in\mathbb{R}^{12}$ 由位置、速度、姿态角和角速度组成，$u\in\mathbb{R}^{4}$ 由四台电机分别产生的推力组成：

$$
\begin{aligned}
\dot{p}_x &= \bigl(c(\phi)c(\psi)s(\theta)+s(\phi)s(\psi)\bigr)w \\
&\quad-\bigl(s(\psi)c(\phi)-c(\psi)s(\phi)s(\theta)\bigr)v+uc(\psi)c(\theta),\\
\dot{p}_y &= \bigl(s(\phi)s(\psi)s(\theta)+c(\phi)c(\psi)\bigr)v \\
&\quad-\bigl(c(\psi)s(\phi)-s(\psi)c(\phi)s(\theta)\bigr)w+us(\psi)c(\theta),\\
\dot{p}_z &= wc(\phi)c(\theta)-us(\theta)+vs(\phi)c(\theta),\\
\dot{u} &= rv-qw+gs(\theta),\\
\dot{v} &= pw-ru-gs(\phi)c(\theta),\\
\dot{w} &= qu-pv+\frac{U_1}{m}-gc(\theta)c(\phi),\\
\dot{\phi} &= r\frac{c(\phi)}{c(\theta)}+q\frac{s(\phi)}{c(\theta)},\\
\dot{\theta} &= qc(\phi)-rs(\phi),\\
\dot{\psi} &= p+rc(\phi)t(\theta)+qs(\phi)t(\theta),\\
\dot{r} &= \frac{1}{I_{zz}}\bigl(U_2-pq(I_{yy}-I_{xx})\bigr),\\
\dot{q} &= \frac{1}{I_{yy}}\bigl(U_3-pr(I_{xx}-I_{zz})\bigr),\\
\dot{p} &= \frac{1}{I_{xx}}\bigl(U_4-qr(I_{zz}-I_{yy})\bigr).
\end{aligned}
\tag{45}
$$

其中，$m,I_{xx},I_{yy},I_{zz},k_r,k_t>0$ 为系统参数，$g=9.8$ 为重力加速度，$c(\cdot)$、$s(\cdot)$、$t(\cdot)$ 分别表示 $\cos(\cdot)$、$\sin(\cdot)$、$\tan(\cdot)$，$(p_x,p_y,p_z)$ 表示四旋翼的位置，$(\phi,\theta,\psi)$ 表示其欧拉角，$u=(U_1,U_2,U_3,U_4)$ 是由推力 $U_1$ 和力矩 $U_2,U_3,U_4$ 组成的输入向量。<sup><a href="#note-14">[14]</a></sup>

向量 $u$ 与各台电机转速之间的关系为：

$$
\begin{bmatrix}U_1\\ U_2\\ U_3\\ U_4\end{bmatrix}
=
\begin{bmatrix}
C_T & C_T & C_T & C_T\\
-dC_T\sqrt{2} & -dC_T\sqrt{2} & dC_T\sqrt{2} & dC_T\sqrt{2}\\
-dC_T\sqrt{2} & dC_T\sqrt{2} & dC_T\sqrt{2} & -dC_T\sqrt{2}\\
-C_D & C_D & -C_D & C_D
\end{bmatrix}
\begin{bmatrix}\omega_1^2\\ \omega_2^2\\ \omega_3^2\\ \omega_4^2\end{bmatrix},
\tag{46}
$$

其中，$\omega_i$ 为第 $i$ 台电机的角速度，$i\in\{1,2,3,4\}$；$C_D$ 为阻力系数，$C_T$ 为推力系数。这些参数的取值如下：$I_{xx}=I_{yy}=1.395\times10^{-5}\,\mathrm{kg\cdot m^2}$，$I_{zz}=2{,}173\times10^{-5}\,\mathrm{kg\cdot m^2}$，$m=0.0299\,\mathrm{kg}$，$C_T=3.1582\times10^{-10}\,\mathrm{N/rpm^2}$，$C_D=7.9379\times10^{-12}\,\mathrm{N/rpm^2}$，$d=0.03973\,\mathrm{m}$（见文献 [80]）。训练 InforMARL 时，我们采用以下奖励函数权重：

$$
\lambda_{\mathrm{nom}}=0.5,\qquad
\lambda_{\mathrm{goal}}=0.1,\qquad
\lambda_{\mathrm{col}}=2.0.
\tag{47}
$$

对于手工构造的 CBF，我们取 $\alpha_0=3$。

对于 CrazyflieDrone 环境，我们采用了与第 VII 节所述硬件实验相似的双层控制架构。所选控制算法计算高层参考速度和偏航角速度，作为底层线性二次调节器（LQR）的输入，由后者进行跟踪。

<p class="paper-footnote" id="note-14"><strong>[14]</strong> 我们注意到，文献 [80] 及其所引用文献中的四旋翼动力学有两处笔误，分别出现在 $\dot{p}_z$ 和 $\dot{p}$ 的表达式中。我们依据基本原理修正了这些笔误。</p>

<h2 id="bios">作者简介</h2>

### Songyuan Zhang

Songyuan Zhang 是美国马萨诸塞州麻省理工学院航空航天系三年级研究生。他于 2021 年在中国北京清华大学获得工程力学专业工学学士学位，就读于钱学森力学班（Tsien Excellence in Engineering Program，TEEP）。他的研究兴趣是为复杂的大规模自主系统学习安全、稳定的控制器。

### Oswin So

Oswin So 于 2021 年在美国佐治亚州亚特兰大的佐治亚理工学院获得计算机科学理学学士学位。他目前是麻省理工学院航空航天系研究生。他的研究兴趣包括约束优化、动力系统安全、多智能体规划和随机最优控制。

### Kunal Garg

Kunal Garg 分别于 2019 年和 2021 年在密歇根大学获得航空航天工程工学硕士和博士学位，并于 2016 年在印度孟买的印度理工学院获得航空航天工程技术学士学位。他目前在麻省理工学院航空航天系担任博士后研究员。此前，他曾在加州大学圣克鲁兹分校电气工程与计算机科学系从事博士后研究。他的研究兴趣包括鲁棒多智能体路径规划，基于切换系统和混杂系统的多智能体协调分析与控制综合，动力系统的有限时间和固定时间稳定性及其在面向时空规约的控制综合中的应用，以及连续时间优化。他是 IEEE 会员。

### Chuchu Fan

Chuchu Fan 于 2019 年在美国伊利诺伊州尚佩恩的伊利诺伊大学厄巴纳－香槟分校电气与计算机工程系获得计算机工程博士学位。她目前任美国马萨诸塞州剑桥市麻省理工学院（MIT）航空航天系及信息与决策系统实验室助理教授。此前，她曾在美国加利福尼亚州帕萨迪纳的加州理工学院从事博士后研究。她在 MIT 的研究组 REALM 运用形式化方法、机器学习和控制理论等严谨的数学方法，设计、分析和验证安全的自主系统。Fan 博士曾获得美国国家科学基金会 CAREER 奖、美国空军科学研究办公室青年研究员奖（原文作 AFSOR YIP Award）、《麻省理工科技评论》35 岁以下创新者称号以及美国计算机协会（ACM）博士论文奖。
</h3></h3></h3></h3>