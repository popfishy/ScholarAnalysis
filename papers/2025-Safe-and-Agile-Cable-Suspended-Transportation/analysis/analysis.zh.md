# MARTS

<div class="review-route"><strong>复读入口</strong><ol><li><a href="#system">系统概述</a>：先看规划器输出什么，以及各机在跟踪时能测到什么。</li><li><a href="#flatness">平坦性映射（Flatness map）</a>：从载荷和缆绳变量出发，顺着公式找到各机的位置、姿态与控制输入。</li><li><a href="#cable-force">缆绳力向量约束</a> → <a href="#constraint-elimination">约束消除（Diffeomorphism）</a>：前一节给出力向量允许的范围，后一节说明优化器怎样通过换变量把搜索限制在该范围内。</li><li><a href="#control">分布式双环控制</a>：沿着位置外环、姿态内环和载荷质量估计阅读。查对照结果时，再展开<a href="#simulation">仿真</a>或<a href="#experiments">实物实验</a>。</li><li><a href="#qa">阅读问答</a>：回看平坦输出、式 (39a)–(39d) 的梯度和第 V 节的优化流程。</li></ol></div>

<h2 id="abstract">摘要</h2>

利用多台飞行机器人（MARs）协同搬运重载，是突破单台飞行机器人载重限制的一种有效方式。然而，现有多飞行机器人运输系统（MARTS）还不能实时生成无碰撞且满足动力学可行性的轨迹，并进一步跟踪敏捷轨迹，尤其是在没有传感器测量载荷和缆绳状态的情况下。因此，现有方案往往只能在简单环境中执行低敏捷度的运输任务。为弥补这一不足，本文提出一套完整的 MARTS 规划与控制方案，实现复杂环境下缆绳悬吊载荷的安全敏捷空中运输（SAAT）。我们推导了飞行机器人的平坦性映射，其中考虑了完整的运动学约束，以及各台飞行机器人与载荷之间的动力学耦合。为提高系统在复杂环境中生成安全、敏捷且动力学可行轨迹的响应速度，我们提出了一种实时时空轨迹规划方法。此外，我们提出一种全分布式控制方案，无需测量载荷和缆绳状态，也无需对载荷实施闭环控制，即可跟踪敏捷轨迹，并能应对载荷质量估计不准及载荷并非质点的情况。我们通过基准对比、消融实验和仿真对所提方法进行了全面验证，最后还在由三台配备机载计算机和传感器的飞行机器人组成的系统上开展了多项实物实验。结果表明，所提方案能够在复杂环境中高效、稳健地实现安全敏捷空中运输。

**关键词：** 多飞行机器人；空中运输；轨迹规划；分布式鲁棒控制。

<h2 id="intro">I. 引言</h2>

与地面运输相比，空中运输不受地形和交通拥堵影响，因而更加省时。在物流、医疗救援以及火灾和灾害等危险现场，空中运输可用于投送各类对时效性要求较高的物资和设备。使用单台飞行机器人运输载荷已经得到广泛研究 [1]–[9]，但单机载重有限，大大制约了它在各领域的应用。

使用多台飞行机器人协同运输，可以提升任意尺寸飞行机器人的载运能力。采用夹爪 [10]、电磁铁 [11] 和刚性杆 [12] 等刚性连接时，载荷与各台飞行机器人组成一个大型欠驱动系统。为了产生所需的加速度，必须先调整整个系统的姿态；载荷又增大了系统的转动惯量，因而降低了机动性。相比之下，缆绳悬吊载荷的方式受到机器人研究界的广泛关注 [13]–[16]：它既省去了额外的执行器，简化了结构、提高了载重能力，又能在尽量减小载荷姿态变化的同时实现敏捷运输。本文研究的正是使用多飞行机器人运输系统搬运缆绳悬吊载荷的问题。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig45.png"><img src="https://arxiv.org/html/2501.15272v1/Fig45.png" alt="原文图 1" loading="lazy"></a></figure>

**图 1　MARTS 的仿真与实物实验。**（A）在自由空间中进行敏捷运输，飞行机器人的推力接近真机所能提供的上限；（B）和（C）分别为在复杂环境中执行安全敏捷空中运输的实拍画面与 RViz 仿真画面。更多信息见[随文视频](https://youtu.be/deD2wD673iI)。

要在复杂环境中快速运输载荷，既需要规划器生成安全且敏捷的轨迹，也需要控制方案准确跟踪这条轨迹。张紧的缆绳使每台飞行机器人与载荷之间既有动力学耦合又有运动学约束，令这两项任务都变得复杂。下面分析几个实际挑战。

第一个挑战是：在存在上述耦合与约束的情况下，如何确保 MARTS 所规划的敏捷轨迹在动力学上可行。受电池续航所限，提高轨迹的敏捷程度有助于提升任务效率 [17]。但轨迹越敏捷，飞行机器人的状态或控制输入就越可能短时或持续超出其机动能力上限，导致较大的跟踪误差，甚至造成系统发散或坠毁。动力学耦合还可能使这一问题更加严重。因此，需要推导同时考虑 MARTS 动力学耦合与运动学约束的平坦性映射，据此计算每台飞行机器人的状态和控制输入，并对它们施加具体约束，以确保动力学可行性。

第二个挑战是：在无法测量载荷和缆绳状态、且载荷本身存在不确定性的情况下，如何跟踪敏捷轨迹。常见的 MARTS 控制方案一般会对载荷实施闭环控制，但这类控制器并不适合敏捷轨迹跟踪。原因之一是，载荷闭环控制实质上是方案中的集中式环节，算出的控制量需要分配并传送给各台飞行机器人。这不仅会带来不利的时延，也不可避免地会把控制量的振荡传递到每台飞行机器人的期望位置。另一方面，从实际任务角度看，难以事先准确掌握载荷质量，在缆绳、尤其是载荷上安装传感器来测量状态也不现实，且实际载荷并非严格意义上的质点。因此，必须有一种能应对载荷不确定性的鲁棒控制方案，既不依赖载荷闭环控制，也不依赖载荷或缆绳的状态测量。

除了以上要求，MARTS 在实际部署时还必须考虑轨迹安全性和规划器的响应速度。只要系统中的任何部分撞上障碍物，或飞行机器人相互碰撞，就可能导致坠毁，因此安全至关重要。快速生成轨迹也很重要：它不仅能加快部署，还能让系统更及时地响应目标变更等突发变化。

基于上述分析，本文提出一套完整的 MARTS 规划与控制方案。据我们所知，这是首项在复杂环境中为 MARTS 的缆绳悬吊载荷安全敏捷空中运输实时生成轨迹的工作；同时，通过使飞行机器人的推力达到其极限，本研究实现了接近系统敏捷性上限的载荷运输。

本文通过缆绳的方向向量和载荷位置间接表示飞行机器人的位置，从而消除运动学约束。首先，我们在考虑 MARTS 动力学耦合与运动学约束的前提下推导平坦性映射，以获得飞行机器人的高阶状态。其次，我们采用一类可用少量时空参数表示的轨迹，并提出高效、轻量的无约束轨迹规划方案。该方案既为系统各部件设置了避障约束、为任意两台飞行机器人设置了相互避碰约束，又以具体的动力学可行性约束确保敏捷轨迹能够执行。此外，我们对每根缆绳的力向量施加约束，再通过微分同胚消去约束，避免得到不理想的局部最优轨迹。再次，我们提出全分布式控制方案，仅凭飞行机器人的状态测量即可跟踪敏捷轨迹，并能应对载荷质量估计不准和非质点载荷。最后，我们在由三台飞行机器人组成的实物系统上部署规划与控制方案，并设计多种实验验证方案，部分结果见图 1。本文的主要贡献如下：

1. 基于飞行机器人位置的间接表示方法，推导考虑每台飞行机器人与载荷之间动力学耦合和运动学约束的平坦性映射。
2. 为 MARTS 提出实时轨迹规划器，兼顾飞行机器人的动力学可行性、系统整体在复杂环境中的安全性，以及各缆绳力向量的有限取值范围，从而生成安全且敏捷的轨迹。
3. 提出用于跟踪敏捷轨迹的鲁棒分布式控制方案，无需对载荷实施闭环控制，也无需测量载荷和缆绳状态，并能应对载荷模型的不确定性。
4. 通过多种仿真和实物实验验证所提规划、控制方案在实际 MARTS 上的有效性，并开源代码，以便研究社区继续推进此类系统的发展。

<h2 id="related">II. 相关工作</h2>

### A. MARTS 的运动规划

已有多项工作 [18]–[20] 基于准静态假设研究 MARTS 的载荷协同操控与运输。但敏捷运输中的惯性力不能简单忽略，因此这些方法的适用范围十分有限。

Manubens 等人 [21] 使用基于转移机制的快速扩展随机树（Transition-based RRT），为 MARTS 搜索无碰撞但不光滑的路径。由于只考虑了简单的动力学，它同样不适用于敏捷运输。Sreenath 等人 [22] 证明，当所有缆绳张紧时，MARTS 具有微分平坦性，并通过最小化平坦输出的六阶导数来规划光滑轨迹。然而，该规划方法既没有考虑复杂环境下 MARTS 的安全性，也没有考虑所规划轨迹的动力学可行性；且它所用的最小 snap（最小化四阶导数）轨迹族 [23] 在调整轨迹时效率不足，无法保证实时规划。Jackson 等人 [24] 将障碍物简化为圆柱体，在简单环境中同时考虑系统安全性与动力学可行性。他们并行求解优化问题，以缓解飞行机器人数量增长导致的求解时间急剧增加；但即使 MARTS 只有三台飞行机器人，求解仍需几秒才能收敛。此外，该方法只施加了不完整的运动学约束，即每台飞行机器人到载荷的相对距离约束，却忽略了相对速度和相对加速度的高阶约束，因此难以保证优化后的轨迹质量。Sun 等人 [25] 考虑了完整的运动学约束和轨迹的动力学可行性，提出实时非线性模型预测控制（NMPC）方法，可随飞行机器人数量增加而良好扩展，但没有考虑 MARTS 在复杂环境中的安全性。Wahba 等人 [26] 同时考虑了完整的运动学约束、动力学可行性和复杂环境下 MARTS 的安全性，却仍未解决实时轨迹规划问题。

### B. MARTS 的控制

Lee 等人 [27]、[28] 假设载荷与缆绳的状态均已知，分别针对质点载荷和刚体载荷提出了 MARTS 的几何控制器。Li 等人 [29] 利用单目视觉和惯性模块，以分布式方式估计缆绳状态及载荷的部分状态，却仍没有考虑几何控制律所需的载荷加速度和加加速度。上述控制器 [27]–[29] 按确定的最小范数原则分配每根缆绳的期望力向量，无法保证飞行机器人彼此不碰撞。为此，后续工作分别提出基于优化 [30] 和基于 NMPC [31] 的力分配方法，利用零空间中的冗余自由度，保证飞行机器人之间的最小安全距离。但文献 [27]–[31] 的控制器都依赖安装在载荷上的专用传感器或标记来估计或测量载荷状态，不便于实际部署。此外，载荷的加速度、加加速度及缆绳角速度会给载荷控制律引入噪声，造成数值不稳定。由于这些方法的力分配均以集中方式完成，也都可归为集中式控制器；集中计算和数据传输产生的时延会限制控制效果，尤其是在敏捷运输时。Wahba 等人 [32] 提出了一种分布式力分配方法。各台飞行机器人使用相同输入，求解同一个具有唯一全局最优解的问题，从而以较低的频率更新各自的期望力向量，并保证结果一致。然而，这一方法仍未从根本上消除对载荷状态的依赖，也未解决噪声对控制的不利影响。

上述控制器 [27]–[32] 的共同点是，都试图对载荷实施闭环控制。但载荷跟踪误差中的振荡会直接引起飞行机器人期望位置的振荡。并且，只有飞行机器人先调整姿态和推力，才能改变缆绳力向量，间接对载荷施加控制力。因此，响应滞后和不可避免的控制误差会从根本上限制这类控制器的性能。这些也是现有研究很少实现敏捷运输的原因。

为应对上述缺点，已有研究提出了全分布式控制方案 [33]、[34]。这些方法让飞行机器人以编队搬运载荷，将缆绳力简单视为可用观测器补偿的外部扰动，但没有考虑动力学耦合带来的不利影响。另外，文献 [35]–[37] 针对梁状载荷研究了分布式领航–跟随控制方案。但跟随者的控制器只能被动响应领航者的运动，这既会造成轨迹不光滑，也缺乏提前规避飞行机器人相互碰撞所需的预见性。

<h2 id="system">III. 系统概述与预备知识</h2>

### A. 系统架构

图 2 展示了本文规划与控制方案的总体架构。我们使用 FAST-lio2 软件包 [38] 融合 LiDAR 特征点与 IMU 数据，构建环境地图。随后运行系统级全局路径规划方法（第 V-A 节），将多飞行机器人运输系统（MARTS）视为一个凸的、可缩放的正棱锥，在地图上搜索一条全局安全路径，以初始化后端安全敏捷轨迹优化所用的稀疏参数。

在安全敏捷轨迹优化的每次迭代中，首先通过微分同胚（第 V-C1 节），将辅助稀疏参数 $\varpi^*,\tau^*$ 映射为唯一表征轨迹的实际稀疏参数 $\mathbf w,\mathbf T$，从而直接消去施加在实际稀疏参数上的缆绳力向量约束。随后求解一组线性方程，从实际稀疏参数生成新轨迹，求解的时间和空间复杂度均为线性（第 IV-B 节）。接下来，通过平坦性映射（第 IV-A 节）计算高阶状态和控制输入，以从安全性（第 IV-C 节）、动力学可行性（第 IV-D 节）以及本方案特有的耦合动力学约束（第 IV-E 节）三个方面评估轨迹质量。同时计算总惩罚代价及其对轨迹参数 $\mathbf c,\mathbf T$ 的梯度。最后，将这些梯度依次反向传播至实际稀疏参数和辅助稀疏参数，并据此更新辅助稀疏参数（第 V-D 节）。当优化满足收敛条件时，将优化后的轨迹发送给各飞行机器人。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig35.png"><img src="https://arxiv.org/html/2501.15272v1/Fig35.png" alt="原文图 2" loading="lazy"></a></figure>

**图 2.** 多飞行机器人运输系统（MARTS）的安全敏捷轨迹规划与鲁棒分布式控制方案概览。

各飞行机器人的里程计信息由扩展卡尔曼滤波器（EKF）估计，该滤波器将动作捕捉系统提供的位置、速度与机载 IMU 数据融合。本文的鲁棒分布式控制方案主要采用各飞行机器人通用的双环控制方法。通过测量电机转速（RPM）估计飞行机器人的推力和控制力矩。外环（第 VI-A 节）采用增量非线性动态逆（INDI）[39]，根据闭环轨迹跟踪控制律、滤波后的加速度及估计的推力向量，计算推力向量指令。内环（第 VI-B 节）利用霍普夫纤维化（Hopf fibration）的旋转分解重构期望姿态，并通过平坦性映射计算期望机体角速度和角加速度；内环也采用 INDI，根据几何姿态控制律、估计的角加速度和控制力矩，计算控制力矩指令。最后，将控制指令转换为调节各电机转速的信号。

### B. 动力学模型

如图 3 所示，本文研究由 $N$ 个飞行机器人组成的 MARTS 对点质量载荷的运输。描述动力学模型所需的符号见表 I。载荷通过一根无质量缆绳悬挂在每个飞行机器人下方。需要指出，缆绳在松弛和绷紧状态之间频繁转换会导致动力学模型切换，不利于控制，甚至可能造成系统失稳坠落。为降低这一风险，规划器避开缆绳松弛状态，生成始终保持缆绳绷紧的轨迹。因此，只需考虑适用于绷紧状态的以下统一动力学模型。

**表 I　符号定义**

| 符号 | 定义 |
|---|---|
| $\mathcal I,\mathcal B^n$ | 世界坐标系、第 $n$ 个飞行机器人的机体坐标系 |
| $\mathbf z_{\mathcal I},\mathbf z_{\mathcal B}^n\in\mathbb R^3$ | $\mathcal I$ 和 $\mathcal B^n$ 的 $z$ 轴 |
| $\mathbf e_3$ | 单位向量 $[0,0,1]^{\mathsf T}$ |
| $m_L\in\mathbb R_{>0}$ | 载荷质量 |
| $m_n\in\mathbb R_{>0}$ | 第 $n$ 个飞行机器人的质量 |
| $\mathbf J_n\in\mathbb R^{3\times3}$ | 第 $n$ 个飞行机器人的转动惯量矩阵 |
| $\mathbf p,\mathbf v\in\mathbb R^3$ | 载荷的位置和速度 |
| $\mathbf p_n,\mathbf v_n\in\mathbb R^3$ | 第 $n$ 个飞行机器人的位置和速度 |
| $\mathbf p_n^k\in\mathbb R^3$ | 第 $n$ 根缆绳上第 $k$ 个采样点的位置 |
| $\mathbf R_n\in\mathrm{SO}(3)$ | 第 $n$ 个飞行机器人的旋转矩阵 |
| $\psi_n\in\mathbb R$ | 第 $n$ 个飞行机器人的偏航角 |
| $\vartheta_n\in\mathbb R$ | 第 $n$ 个飞行机器人的倾角，即 $\mathbf z_{\mathcal B}^n$ 与 $\mathbf z_{\mathcal I}$ 的夹角 |
| $\mathbf q_n$ | 第 $n$ 个飞行机器人的姿态四元数 |
| $\boldsymbol\omega_n\in\mathbb R^3$ | 第 $n$ 个飞行机器人在 $\mathcal B^n$ 中表示的机体角速度 |
| $\boldsymbol\rho_n\in\mathbb S^2$ | 第 $n$ 根缆绳在 $\mathcal I$ 中表示的单位方向向量，由载荷指向第 $n$ 个飞行机器人 |
| $\boldsymbol\tau_n\in\mathbb R^3$ | 第 $n$ 个飞行机器人在 $\mathcal B^n$ 中表示的控制力矩 |
| $\mathbf f_n\in\mathbb R^3$ | 第 $n$ 个飞行机器人经质量归一化的推力向量 |
| $f_n\in\mathbb R_{>0}$ | 第 $n$ 个飞行机器人经质量归一化的推力大小 |
| $F_n\in\mathbb R_{>0}$ | 第 $n$ 根缆绳的张力 |
| $\theta_n,\phi_n\in\mathbb R$ | 第 $n$ 根缆绳相对于 $\mathcal I$ 的俯仰角和方位角 |
| $l\in\mathbb R_{>0}$ | 第 $n$ 根缆绳的长度 |
| $g\in\mathbb R_{>0}$ | 重力加速度 |

载荷的动力学模型为

$$
\dot{\mathbf p}=\mathbf v,\tag{1a}
$$

$$
\dot{\mathbf v}=-g\mathbf e_3+\sum_{n=1}^{N}F_n\boldsymbol\rho_n/m_L.\tag{1b}
$$

所有飞行机器人采用相同的动力学模型。第 $n$ 个飞行机器人的动力学模型为

$$
\dot{\mathbf p}_n=\mathbf v_n,\tag{2a}
$$

$$
\dot{\mathbf v}_n=-g\mathbf e_3+f_n\mathbf R_n\mathbf e_3/m_n-F_n\boldsymbol\rho_n/m_n,\tag{2b}
$$

$$
\dot{\mathbf R}_n=\mathbf R_n\widehat{\boldsymbol\omega}_n,\tag{2c}
$$

$$
\mathbf J_n\dot{\boldsymbol\omega}_n=-\boldsymbol\omega_n\times\mathbf J_n\boldsymbol\omega_n+\boldsymbol\tau_n,\tag{2d}
$$

其中 $\widehat{\cdot}$ 表示将向量转换为反对称矩阵的算子。

### C. 运动学约束的消去

第 $n$ 根绷紧的缆绳在载荷与第 $n$ 个飞行机器人之间施加如下运动学约束：

$$
\|\mathbf p_n-\mathbf p\|_2\equiv l.\tag{3}
$$

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig25.png"><img src="https://arxiv.org/html/2501.15272v1/Fig25.png" alt="原文图 3" loading="lazy"></a></figure>

**图 3.** 多飞行机器人运输系统（MARTS）运输缆绳悬吊载荷的示意图，以及用于表征 $\boldsymbol\rho_n$ 的 $\theta_n,\phi_n$ 的定义。

需要指出，对式 (3) 求时间导数也隐含着对 $\mathbf v_n,\mathbf v$ 及其高阶导数的约束。本文用载荷位置 $\mathbf p$ 和第 $n$ 根缆绳的方向向量 $\boldsymbol\rho_n$ 间接表示第 $n$ 个飞行机器人的位置：

$$
\mathbf p_n=\mathbf p+l\boldsymbol\rho_n,\tag{4}
$$

由此，$\mathbf p,\mathbf p_n$ 及其高阶导数始终满足由式 (3) 导出的全部运动学约束，因而无须再显式施加这些约束。

一般来说，可以像文献 [22] 那样，选择力向量 $F_n\boldsymbol\rho_n$ 的三个分量来表征该向量。将 $F_n\boldsymbol\rho_n$ 单位化后，即可得到 $\boldsymbol\rho_n$，进而求出 $\mathbf p_n$。然而，当范数 $\|F_n\boldsymbol\rho_n\|_2$ 趋于零时，求解 $\mathbf p_n$ 会遇到奇异性。为避开这一奇异性，我们引入第 $n$ 根缆绳的俯仰角 $\theta_n$ 和方位角 $\phi_n$ 两个变量，如图 3 所示。于是，$\boldsymbol\rho_n$ 可表示为

$$
\boldsymbol\rho_n=[\cos(\theta_n)\cos(\phi_n),\ \cos(\theta_n)\sin(\phi_n),\ \sin(\theta_n)]^{\mathsf T}.\tag{5}
$$

令 $\boldsymbol\xi_n=(\theta_n,\phi_n,F_n)^{\mathsf T}\in\mathbb R^3$，则 $F_n\boldsymbol\rho_n$ 可由 $\boldsymbol\xi_n$ 唯一表征。采用 $\boldsymbol\xi_n$ 的另一优点是，可以直接对它施加与 $F_n\boldsymbol\rho_n$ 方向和大小有关的约束，而无须构造从 $F_n\boldsymbol\rho_n$ 求取 $\boldsymbol\xi_n$ 的非线性映射。因此，可以方便地设计微分同胚来消去这些约束（第 V-C1 节）。

### D. 扩展平坦输出变量

MARTS 是一个具有微分平坦性的系统。对第 $n$ 个飞行机器人，可将 $\mathbf p,\boldsymbol\xi_n,\psi_n$ 作为平坦输出变量。将 $\mathbf p$ 与所有 $n\in\{1,\ldots,N\}$ 对应的 $\boldsymbol\xi_n,\psi_n$ 合并，得到

$$
\mathbf Z=(\mathbf p^{\mathsf T},\boldsymbol\xi_1^{\mathsf T},\psi_1,\ldots,\boldsymbol\xi_N^{\mathsf T},\psi_N)^{\mathsf T}\in\mathbb R^{4N+3},\tag{6}
$$

称为 MARTS 的扩展平坦输出变量。实际上，$\mathbf Z\setminus\{\boldsymbol\xi_N\}\in\mathbb R^{4N}$ 本身就可以作为 MARTS 的一组平坦输出，因为仅凭 $\mathbf Z\setminus\{\boldsymbol\xi_N\}$ 就足以确定 $\boldsymbol\xi_N$，详见文献 [22]。为避免计算从 $\mathbf Z\setminus\{\boldsymbol\xi_N\}$ 到 $\boldsymbol\xi_N$ 的复杂映射，我们解除二者的绑定，在 $\mathbf Z$ 中保留冗余自由度 $\boldsymbol\xi_N$。为此，在优化期间需要对 $\mathbf Z$ 另外施加式 (1b) 所示的动力学约束（第 IV-E 节）。微分平坦性使我们只需在低维的扩展平坦输出空间 $\mathbf Z$ 中进行轨迹优化。

对任意正整数 $s\ge 1$，将 $\mathbf Z^{[s-1]}\in\mathbb R^{s\times(4N+3)}$ 记为

$$
\mathbf Z^{[s-1]}=(\mathbf Z^{\mathsf T},\dot{\mathbf Z}^{\mathsf T},\ldots,(\mathbf Z^{(s-1)})^{\mathsf T})^{\mathsf T}.\tag{7}
$$

<h2 id="planning">IV. 安全敏捷空中运输规划</h2>

<h3 id="flatness">A. 平坦性映射</h3>

本节基于式 (4) 的间接表示，推导第 $n$ 个飞行机器人的平坦性映射。首先，由式 (2b) 可得到经质量归一化的推力向量：

$$
\mathbf f_n=\ddot{\mathbf p}+l\ddot{\boldsymbol\rho}_n+g\mathbf e_3+F_n\boldsymbol\rho_n/m.\tag{8}
$$

由于 $\mathbf f_n$ 的方向与 $\mathbf z_{\mathcal B}^n$ 平行，因此

$$
\mathbf z_{\mathcal B}^n=\mathcal N(\mathbf f_n),\tag{9}
$$

其中 $\mathcal N:\mathbb R^3\to\mathbb R^3$ 为向量单位化函数，定义为 $\mathcal N(\mathbf x)\triangleq\mathbf x/\|\mathbf x\|_2$，$\mathbf x\in\mathbb R^3$。为了从 $\mathbf z_{\mathcal B}^n,\psi_n$ 恢复与 $\mathbf R_n$ 对应的四元数 $\mathbf q_n$，我们采用称为霍普夫纤维化的旋转分解 [40]，这种分解引入的奇异点最少。构造机体系时，先将世界坐标系 $\mathcal I$ 绕其 $z$ 轴 $\mathbf z_{\mathcal I}$ 旋转 $\psi_n$，再绕当前的 $y$ 轴继续旋转，直至 $z$ 轴与 $\mathbf z_{\mathcal B}^n$ 重合。相应的四元数可计算为

$$
\mathbf q_n=\mathbf q_{\mathbf z_{\mathcal B}^n}\odot\mathbf q_{\psi_n},\tag{10}
$$

其中 $\odot$ 表示四元数乘法。对任意向量 $\mathbf x\in\mathbb R^3$ 和四元数 $\mathbf q$，分别用 $x_1,x_2,x_3$ 表示 $\mathbf x$ 的三个分量，用 $q^w,q^x,q^y,q^z$ 表示 $\mathbf q$ 的四个分量。于是，$\mathbf q_{\psi_n}$ 和 $\mathbf q_{\mathbf z_{\mathcal B}^n}$ 可展开为

$$
\mathbf q_{\psi_n}=\left(\cos\frac{\psi_n}{2},0,0,\sin\frac{\psi_n}{2}\right),\tag{11a}
$$

$$
\mathbf q_{\mathbf z_{\mathcal B}^n}=\frac{(z_{\mathcal B,3}^n+1,-z_{\mathcal B,2}^n,z_{\mathcal B,1}^n,0)}{\sqrt{2(z_{\mathcal B,3}^n+1)}}.\tag{11b}
$$

因为倾角 $\vartheta_n$ 只与 $q_n^x,q_n^y$ 有关，以下仅给出这两个分量的表达式：

$$
q_n^x=\frac{-1}{\sqrt{2(z_{\mathcal B,3}^n+1)}}\left(z_{\mathcal B,2}^n\cos\frac{\psi_n}{2}-z_{\mathcal B,1}^n\sin\frac{\psi_n}{2}\right),\tag{12a}
$$

$$
q_n^y=\frac{1}{\sqrt{2(z_{\mathcal B,3}^n+1)}}\left(z_{\mathcal B,1}^n\cos\frac{\psi_n}{2}+z_{\mathcal B,2}^n\sin\frac{\psi_n}{2}\right).\tag{12b}
$$

于是，倾角 $\vartheta_n$ 可计算为

$$
\vartheta_n=\arccos\bigl[1-2\bigl((q_n^x)^2+(q_n^y)^2\bigr)\bigr],\tag{13}
$$

机体角速度 $\boldsymbol\omega_n$ 则可计算为

$$
\boldsymbol\omega_n=2\mathbf q_n^{-1}\odot\dot{\mathbf q}_n.\tag{14}
$$

对 $\mathbf q_n$ 求逆并求导，最终得到

$$
\omega_{n,1}=\dot z_{\mathcal B,1}^n\sin(\psi_n)-\dot z_{\mathcal B,2}^n\cos(\psi_n)-\frac{\dot z_{\mathcal B,3}^n[z_{\mathcal B,1}^n\sin(\psi_n)-z_{\mathcal B,2}^n\cos(\psi_n)]}{z_{\mathcal B,3}^n+1},\tag{15a}
$$

$$
\omega_{n,2}=\dot z_{\mathcal B,1}^n\cos(\psi_n)+\dot z_{\mathcal B,2}^n\sin(\psi_n)-\frac{\dot z_{\mathcal B,3}^n[z_{\mathcal B,1}^n\cos(\psi_n)+z_{\mathcal B,2}^n\sin(\psi_n)]}{z_{\mathcal B,3}^n+1},\tag{15b}
$$

$$
\omega_{n,3}=\frac{z_{\mathcal B,2}^n\dot z_{\mathcal B,1}^n-z_{\mathcal B,1}^n\dot z_{\mathcal B,2}^n}{z_{\mathcal B,3}^n+1}+\dot\psi_n,\tag{15c}
$$

其中，向量的时间导数 $\dot{\mathbf z}_{\mathcal B}^n$ 按下式求得：

$$
\dot{\mathbf z}_{\mathcal B}^n=\frac{1}{\|\mathbf f_n\|_2}\left(\mathbf I-\frac{\mathbf f_n\mathbf f_n^{\mathsf T}}{\|\mathbf f_n\|_2^2}\right)\dot{\mathbf f}_n,\tag{16a}
$$

$$
\dot{\mathbf f}_n=\dddot{\mathbf p}+l\dddot{\boldsymbol\rho}_n+\frac{1}{m}(\dot F_n\boldsymbol\rho_n+F_n\dot{\boldsymbol\rho}_n).\tag{16b}
$$

### B. 轨迹表示

平坦性映射仅依赖于平坦输出变量，因此无须对动力学方程积分即可获得系统状态和控制输入。本文使用多维分段多项式表示平坦输出轨迹，从而通过改变平坦输出轨迹来完成 MARTS 的运动规划。令 $\mathbf Z(t)$ 表示一个 $4N+3$ 维、分为 $M$ 段的 $2s$ 阶多项式。其第 $m$ 段定义为

$$
\mathbf Z|_m(t)=\mathbf c_m^{\mathsf T}\boldsymbol\beta(t),\qquad \forall t\in[0,T_m],\tag{17}
$$

其中，$\mathbf c_m\in\mathbb R^{2s\times(4N+3)}$ 为系数矩阵，$\boldsymbol\beta(t)=[1,t^1,\ldots,t^{2s-1}]^{\mathsf T}$ 为自然基，$T_m\in\mathbb R_{>0}$ 为第 $m$ 段的时长。因此，系数矩阵 $\mathbf c=(\mathbf c_1^{\mathsf T},\ldots,\mathbf c_M^{\mathsf T})^{\mathsf T}\in\mathbb R^{2sM\times(4N+3)}$ 与时间向量 $\mathbf T=(T_1,\ldots,T_M)^{\mathsf T}\in\mathbb R_{>0}^M$ 足以完整表示平坦输出轨迹 $\mathbf Z(t)$。

为提高轨迹优化的效率，本文采用一种先进的多项式轨迹类 $\mathcal C_{\mathrm{MINCO}}$ [41]。给定一组稀疏表示参数 $\{\mathbf w,\mathbf T\}$，$\mathcal C_{\mathrm{MINCO}}$ 构造线性方程组 $\mathcal L$，由 $\{\mathbf w,\mathbf T\}$ 求出 $\{\mathbf c,\mathbf T\}$：

$$
(\mathbf c,\mathbf T)=\mathcal L(\mathbf w,\mathbf T),\tag{18}
$$

从而生成分段多项式，即平坦输出轨迹 $\mathbf Z(t)$。其中，$\mathbf w=(\mathbf w_1,\ldots,\mathbf w_{M-1})^{\mathsf T}\in\mathbb R^{(4N+3)\times(M-1)}$；对任意 $m'\in\{1,\ldots,M-1\}$，$\mathbf w_{m'}=((\mathbf p^{m'})^{\mathsf T},(\boldsymbol\xi_1^{m'})^{\mathsf T},\psi_1^{m'},\ldots,(\boldsymbol\xi_N^{m'})^{\mathsf T},\psi_N^{m'})\in\mathbb R^{4N+3}$ 是连接第 $m'$ 段与第 $m'+1$ 段的第 $m'$ 个衔接点。由 $\{\mathbf w,\mathbf T\}$ 确定各衔接点的连续性条件，再结合起始和终止时刻的边界条件，$\mathcal C_{\mathrm{MINCO}}$ 直接求解 $\mathcal L$ 即可生成唯一一条满足所有条件的最小控制代价轨迹，无须进行耗时的迭代优化。

### C. 安全约束

在复杂环境中，系统任一部分与障碍物碰撞，或系统内任意两个飞行机器人相撞，都可能导致 MARTS 坠毁。本节构造安全约束，以避免与障碍物碰撞以及飞行机器人之间相撞。同时，我们设计可微度量，并推导其对轨迹参数 $\mathbf c,\mathbf T$ 的梯度。在以下各节中，假设表 I 定义的所有状态与控制输入均对应于轨迹第 $m$ 段上的某一特定点。具体如下。

#### 1）避障约束

避障约束用于避免与障碍物碰撞。完整避障要求所有缆绳随轨迹扫过的 $N$ 个曲面、$N$ 个飞行机器人的轨迹以及载荷轨迹均不与任何障碍物相交。本文维护一个欧氏有符号距离场（ESDF）。为评估点 $\mathbf p^*\in\mathbb R^3$ 与障碍物之间的安全裕度，定义可微度量 $\mathcal M_{\mathrm{oa}}:\mathbb R^3\times\mathbb R_{>0}\to\mathbb R$：

$$
\mathcal M_{\mathrm{oa}}(\mathbf p^*,d)=d-\mathcal E(\mathbf p^*),\tag{19}
$$

其中，$\mathcal E(\mathbf p^*)$ 为由 ESDF 得到的 $\mathbf p^*$ 与最近障碍物之间的距离，$d\in\mathbb R_{>0}$ 为与障碍物间应保持的安全距离。

令 $d_{\mathrm{oa}}^c\in\mathbb R_{>0}$、$d_{\mathrm{oa}}^Q\in\mathbb R_{>0}$、$d_{\mathrm{oa}}^L\in\mathbb R_{>0}$ 分别表示缆绳采样点、飞行机器人和载荷的安全距离。对载荷施加如下避障约束：

$$
\mathcal M_{\mathrm{oa}}(\mathbf p,d_{\mathrm{oa}}^L)<0.\tag{20}
$$

对任意 $n\in\{1,\ldots,N\}$，对第 $n$ 个飞行机器人施加如下避障约束：

$$
\mathcal M_{\mathrm{oa}}(\mathbf p_n,d_{\mathrm{oa}}^Q)<0.\tag{21}
$$

对第 $n$ 根缆绳，沿绳均匀采样 $K$ 个点。对每个 $k\in\{1,\ldots,K\}$ 和每个 $n\in\{1,\ldots,N\}$，在第 $n$ 根缆绳的第 $k$ 个采样点 $\mathbf p_n^k$ 处施加如下避障约束：

$$
\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)<0,\tag{22}
$$

其中，$\mathbf p_n^k$ 按下式计算：

$$
\mathbf p_n^k=\mathbf p+\frac{lk}{K+1}\boldsymbol\rho_n.\tag{23}
$$

式 (20) 中载荷避障约束的惩罚函数 $J_{\mathrm{oa}}^0$ 定义为

$$
J_{\mathrm{oa}}^0=\mathcal L_\mu\bigl[\mathcal M_{\mathrm{oa}}(\mathbf p,d_{\mathrm{oa}}^L)\bigr],\tag{24}
$$

式 (21) 和式 (22) 中第 $n$ 个飞行机器人与第 $n$ 根缆绳的避障约束所对应的惩罚函数 $J_{\mathrm{oa}}^n$ 定义为

$$
J_{\mathrm{oa}}^n=\sum_{k=1}^{K}\mathcal L_\mu\bigl[\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)\bigr]+\mathcal L_\mu\bigl[\mathcal M_{\mathrm{oa}}(\mathbf p_n,d_{\mathrm{oa}}^Q)\bigr],\tag{25}
$$

其中，$\mathcal L_\mu:\mathbb R\to\mathbb R$ 是二阶连续可微的平滑函数，定义为

$$
\mathcal L_\mu(x)=
\begin{cases}
0,&x\le0,\\
(\mu-x/2)(x/\mu)^3,&0<x\le\mu,\\
x-\mu/2,&x>\mu,
\end{cases}\tag{26}
$$

它使截断线性函数在 $x=0$ 处平滑过渡。

最后，$\mathcal M_{\mathrm{oa}}(\mathbf p,d_{\mathrm{oa}}^L)$ 对 $\mathbf c_m,T_m$ 的梯度推导如下：

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p,d_{\mathrm{oa}}^L)}{\partial\mathbf c_{m,\mathbf p}}=-\nabla\mathcal E(\mathbf p)^{\mathsf T}\otimes\boldsymbol\beta,\tag{27a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p,d_{\mathrm{oa}}^L)}{\partial T_m}=-\nabla\mathcal E(\mathbf p)^{\mathsf T}\mathbf v,\tag{27b}
$$

其中，$\otimes$ 为克罗内克积，$\nabla\mathcal E:\mathbb R^3\to\mathbb R^3$ 为查询 ESDF 梯度的算子。

令 $\boldsymbol\Phi_n=(\theta_n,\phi_n)^{\mathsf T}$，$\varrho_k=lk/(K+1)$。$\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)$ 对 $\mathbf c_m,T_m$ 的梯度计算如下：

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)}{\partial\mathbf c_{m,\mathbf p}}=-\nabla\mathcal E(\mathbf p_n^k)^{\mathsf T}\otimes\boldsymbol\beta,\tag{28a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)}{\partial\mathbf c_{m,\boldsymbol\Phi_n}}=-\left(\varrho_k\nabla\mathcal E(\mathbf p_n^k)^{\mathsf T}\frac{\partial\boldsymbol\rho_n}{\partial\boldsymbol\Phi_n}\right)\otimes\boldsymbol\beta,\tag{28b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)}{\partial\mathbf c_{m,F_n}}=0,\tag{28c}
$$

$$
\frac{\partial\mathcal M_{\mathrm{oa}}(\mathbf p_n^k,d_{\mathrm{oa}}^c)}{\partial T_m}=-\left(\dot{\mathbf p}+\varrho_k\frac{\partial\boldsymbol\rho_n}{\partial\boldsymbol\Phi_n}\dot{\boldsymbol\Phi}_n\right)^{\mathsf T}\nabla\mathcal E(\mathbf p_n^k).\tag{28d}
$$

注意，$\mathbf c_{m,\mathbf p}$ 表示 $\mathbf c_m$ 中对应于 $\mathbf Z$ 的变量 $\mathbf p$ 的子矩阵。$\mathcal M_{\mathrm{oa}}(\mathbf p_n,d_{\mathrm{oa}}^Q)$ 对 $\mathbf c_m,T_m$ 的梯度可以类似地由式 (28a)–(28d) 得到，只需将 $\mathbf p_n^k,d_{\mathrm{oa}}^c,\varrho_k$ 分别替换为 $\mathbf p_n,d_{\mathrm{oa}}^Q,1$，这里不再列出。

#### 2）机器人间避碰约束

机器人间避碰约束用于避免飞行机器人相互碰撞。为了评估两个飞行机器人之间的安全裕度，设计可微度量 $\mathcal M_{\mathrm{ra}}:\mathbb R^3\times\mathbb R^3\times\mathbb R_{>0}\to\mathbb R$：

$$
\mathcal M_{\mathrm{ra}}(\mathbf p,\mathbf p',d)=d^2-\|\mathbf p-\mathbf p'\|^2,\tag{29}
$$

对每个 $n\in\{1,\ldots,N-1\}$ 和每个 $n'\in\{n+1,\ldots,N\}$，在第 $n$ 个与第 $n'$ 个飞行机器人之间施加如下避碰约束：

$$
\mathcal M_{\mathrm{ra}}(\mathbf p_n,\mathbf p_{n'},d_{\mathrm{ra}}^Q)<0,\tag{30a}
$$

其中，$d_{\mathrm{ra}}^Q\in\mathbb R_{>0}$ 为飞行机器人之间的安全距离。所有机器人间避碰约束的惩罚函数 $J_{\mathrm{ra}}$ 定义为

$$
J_{\mathrm{ra}}=\sum_{i=1}^{N-1}\sum_{j=i+1}^{N}\mathcal L_\mu\bigl[\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)\bigr].\tag{31}
$$

最后，$\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)$ 对 $\mathbf c_m,T_m$ 的梯度为

$$
\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial\mathbf c_{m,\mathbf p}}=0,\tag{32a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial\mathbf c_{m,\boldsymbol\rho_i}}=-2l\left[(\mathbf p_i-\mathbf p_j)^{\mathsf T}\frac{\partial\boldsymbol\rho_i}{\partial\boldsymbol\Phi_i}\right]\otimes\boldsymbol\beta,\tag{32b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial\mathbf c_{m,\boldsymbol\rho_j}}=2l\left[(\mathbf p_i-\mathbf p_j)^{\mathsf T}\frac{\partial\boldsymbol\rho_j}{\partial\boldsymbol\Phi_j}\right]\otimes\boldsymbol\beta,\tag{32c}
$$

$$
\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial\mathbf c_{m,F_i}}=\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial\mathbf c_{m,F_j}}=0,\tag{32d}
$$

$$
\frac{\partial\mathcal M_{\mathrm{ra}}(\mathbf p_i,\mathbf p_j,d_{\mathrm{ra}}^Q)}{\partial T_m}=-2l\left(\frac{\partial\boldsymbol\rho_i}{\partial\boldsymbol\Phi_i}\dot{\boldsymbol\Phi}_i-\frac{\partial\boldsymbol\rho_j}{\partial\boldsymbol\Phi_j}\dot{\boldsymbol\Phi}_j\right)^{\mathsf T}\!\cdot(\mathbf p_i-\mathbf p_j).\tag{32e}
$$

### D. 动力学可行性约束

在 MARTS 中，任一飞行机器人的状态或控制输入超限，都会导致系统坠毁。为保证实际的 MARTS 能够执行敏捷轨迹，本节对各飞行机器人的状态和控制输入施加动力学可行性约束。缩短轨迹持续时间会提高敏捷性；这些约束用来限制沿轨迹的瞬时状态与控制输入。对每个飞行机器人考虑四类约束：最大速度、经质量归一化的推力上下限、最大倾角以及最大机体角速度。具体如下。

#### 1）最大速度约束

对标量 $a$，定义度量 $\mathcal M:\mathbb R\times\mathbb R_{>0}\to\mathbb R$，以评估 $a$ 是否超过上界 $\bar a$：

$$
\mathcal M(a,\bar a)=a-\bar a.\tag{33}
$$

因此，对每个 $n\in\{1,\ldots,N\}$，按下式限制第 $n$ 个飞行机器人的最大速度：

$$
\|\mathbf v_n\|^2<v_{\max}^2,\tag{34}
$$

其中，$v_{\max}$ 为飞行机器人的最大允许速度。式 (34) 所示约束的惩罚函数定义为

$$
J_{\mathbf v_n}=\mathcal L_\mu\!\left(\mathcal M_{\mathrm{df}}^{\mathbf v_n}(\|\mathbf v_n\|^2,v_{\max}^2)\right).\tag{35}
$$

式 (35) 在符号 $\mathcal M$ 上加上角标 $\mathbf v_n$ 和下标 $\mathrm{df}$，表示与该上角标所示变量有关的动力学约束。为简明起见，下文将 $\mathcal M_{\mathrm{df}}^{\mathbf v_n}(\|\mathbf v_n\|^2,v_{\max}^2)$ 简记为 $\mathcal M_{\mathrm{df}}^{\mathbf v_n}$。最后，$\mathcal M_{\mathrm{df}}^{\mathbf v_n}$ 对 $\mathbf c_m,T_m$ 的梯度按下式计算：

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\mathbf c_{m,\mathbf p}}=\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\dot{\mathbf p}}\right)^{\mathsf T}\otimes\dot{\boldsymbol\beta},\tag{36a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\mathbf c_{m,\boldsymbol\rho_n}}=\sum_{j\in\Pi_v}\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\dot{\boldsymbol\rho}_n}\right)^{\mathsf T}\frac{\partial\dot{\boldsymbol\rho}_n}{\partial\boldsymbol\Phi_n^{(j)}}\right]\otimes\boldsymbol\beta^{(j)},\tag{36b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\mathbf c_{m,F_n}}=0,\tag{36c}
$$

$$
\begin{aligned}
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial T_m}
&=\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\dot{\boldsymbol\rho}_n}\right)^{\mathsf T}\sum_{j\in\Pi_v}\frac{\partial\dot{\boldsymbol\rho}_n}{\partial\boldsymbol\Phi_n^{(j)}}\boldsymbol\Phi_n^{(j+1)}\\
&\quad+\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf v_n}}{\partial\dot{\mathbf p}}\right)^{\mathsf T}\ddot{\mathbf p},
\end{aligned}\tag{36d}
$$

其中，$\Pi_v=\{0,1\}$ 是与该约束有关的索引集。

<h4 id="thrust-limits">2）最大和最小推力约束</h4>

实际飞行机器人能提供的推力有限。因此，为确保系统的可控性，对所有 $n\in\{1,\ldots,N\}$，将经质量归一化的推力大小 $\|\mathbf f_n\|$ 限制在实际飞行机器人所能提供的最大推力 $f_{\max}$ 与最小推力 $f_{\min}$ 之间：

$$
f_{\min}\le\|\mathbf f_n\|\le f_{\max}.\tag{37}
$$

令 $f_{\mathrm{avg}}=(f_{\max}+f_{\min})/2$，$f_{\mathrm{rag}}=(f_{\max}-f_{\min})/2$，则式 (37) 所示约束的惩罚函数定义为

$$
J_{\mathbf f_n}=\mathcal L_\mu\!\left(\mathcal M_{\mathrm{df}}^{\mathbf f_n}\bigl((\|\mathbf f_n\|-f_{\mathrm{avg}})^2,f_{\mathrm{rag}}\bigr)\right).\tag{38}
$$

于是，$\mathcal M_{\mathrm{df}}^{\mathbf f_n}$ 对 $\mathbf c_m,T_m$ 的梯度为

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf c_{m,\mathbf p}}=\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf f_n}\right)^{\mathsf T}\frac{\partial\mathbf f_n}{\partial\ddot{\mathbf p}}\right]\otimes\ddot{\boldsymbol\beta},\tag{39a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf c_{m,\boldsymbol\rho_n}}=\sum_{i\in\Pi_f}\sum_{j=0}^{i}\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf f_n}\right)^{\mathsf T}\frac{\partial\mathbf f_n}{\partial\boldsymbol\rho_n^{(i)}}\frac{\partial\boldsymbol\rho_n^{(i)}}{\partial\boldsymbol\Phi_n^{(j)}}\right]\otimes\boldsymbol\beta^{(j)},\tag{39b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf c_{m,F_n}}=\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf f_n}\right)^{\mathsf T}\frac{\partial\mathbf f_n}{\partial F_n}\right]\boldsymbol\beta,\tag{39c}
$$

$$
\begin{aligned}
\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial T_m}
&=\sum_{i\in\Pi_f}\sum_{j=0}^{i}\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf f_n}\right)^{\mathsf T}\frac{\partial\mathbf f_n}{\partial\boldsymbol\rho_n^{(i)}}\frac{\partial\boldsymbol\rho_n^{(i)}}{\partial\boldsymbol\Phi_n^{(j)}}\boldsymbol\Phi_n^{(j+1)}\\
&\quad+\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\mathbf f_n}}{\partial\mathbf f_n}\right)^{\mathsf T}\left(\frac{\partial\mathbf f_n}{\partial\ddot{\mathbf p}}\dddot{\mathbf p}+\frac{\partial\mathbf f_n}{\partial F_n}\dot F_n\right),
\end{aligned}\tag{39d}
$$

其中，索引集 $\Pi_f=\{0,2\}$。

#### 3）最大倾角约束

对每个 $n\in\{1,\ldots,N\}$，限制第 $n$ 个飞行机器人的倾角 $\vartheta_n$：

$$
\vartheta_n\le\vartheta_{\max},\tag{40}
$$

其中，$\vartheta_{\max}$ 为最大允许倾角。于是，式 (40) 所示约束的惩罚函数定义为

$$
J_{\vartheta_n}=\mathcal L_\mu\!\left(\mathcal M_{\mathrm{df}}^{\vartheta_n}(\vartheta_n,\vartheta_{\max})\right).\tag{41}
$$

由于 $\mathcal M_{\mathrm{df}}^{\vartheta_n}$ 与 $\mathcal M_{\mathrm{df}}^{\mathbf f_n}$ 一样依赖于 $\mathbf f_n$，$\partial\mathcal M_{\mathrm{df}}^{\vartheta_n}/\partial\mathbf c_m$ 和 $\partial\mathcal M_{\mathrm{df}}^{\vartheta_n}/\partial T_m$ 的表达式与式 (39a)–(39d) 类似，只需将 $\mathcal M_{\mathrm{df}}^{\mathbf f_n}$ 换成 $\mathcal M_{\mathrm{df}}^{\vartheta_n}$。其中，$\partial\mathcal M_{\mathrm{df}}^{\vartheta_n}/\partial\mathbf f_n$ 可按下式计算：

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\vartheta_n}}{\partial\mathbf f_n}=\sum_{i\in\Pi_\vartheta}\frac{\partial\mathcal M_{\mathrm{df}}^{\vartheta_n}}{\partial q_n^i}\left(\frac{\partial q_n^i}{\partial\mathbf z_{\mathcal B}^n}\right)^{\mathsf T}\frac{\mathbf z_{\mathcal B}^n}{\partial\mathbf f_n},\tag{42}
$$

其中，索引集 $\Pi_\vartheta=\{x,y\}$。

#### 4）最大机体角速度约束

对每个 $n\in\{1,\ldots,N\}$，限制机体角速度的上界：

$$
\|\boldsymbol\omega_n\|\le\omega_{\max},\tag{43}
$$

其中，$\omega_{\max}$ 为敏捷飞行时允许的最大机体角速度。式 (43) 所示约束的惩罚函数定义为

$$
J_{\boldsymbol\omega_n}=\mathcal L_\mu\!\left(\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}(\|\boldsymbol\omega_n\|_2^2,\omega_{\max}^2)\right).\tag{44}
$$

$\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}$ 对 $\mathbf c_m,T_m$ 的梯度计算如下：

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf c_{m,\mathbf p}}=\sum_{i\in\Pi_\omega}\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial\mathbf p^{(i+2)}}\right]\otimes\boldsymbol\beta^{(i+2)},\tag{45a}
$$

$$
\begin{aligned}
\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf c_{m,\boldsymbol\rho_n}}
&=\sum_{i\in\Pi_\omega}\sum_{j\in\Pi_\omega^i}\sum_{k=0}^{j}\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial\boldsymbol\rho_n^{(j)}}\frac{\partial\boldsymbol\rho_n^{(j)}}{\partial\boldsymbol\Phi_n^{(k)}}\right]\otimes\boldsymbol\beta^{(k)},
\end{aligned}\tag{45b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf c_{m,F_n}}=\sum_{i\in\Pi_\omega}\sum_{j=0}^{i}\left[\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial F_n^{(j)}}\right]\boldsymbol\beta^{(j)},\tag{45c}
$$

$$
\begin{aligned}
\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial T_m}
&=\sum_{i\in\Pi_\omega}\sum_{j\in\Pi_\omega^i}\sum_{k=0}^{j}\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial\boldsymbol\rho_n^{(j)}}\frac{\partial\boldsymbol\rho_n^{(j)}}{\partial\boldsymbol\Phi_n^{(k)}}\boldsymbol\Phi_n^{(k+1)}\\
&\quad+\sum_{i\in\Pi_\omega}\sum_{j=0}^{i}\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial F_n^{(j)}}F_n^{(j+1)}\\
&\quad+\sum_{i\in\Pi_\omega}\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}\right)^{\mathsf T}\frac{\partial\mathbf f_n^{(i)}}{\partial\mathbf p^{(i+2)}}\mathbf p^{(i+3)},
\end{aligned}\tag{45d}
$$

其中，索引集分别定义为 $\Pi_\omega=\{0,1\}$、$\Pi_\omega^0=\{0,2\}$、$\Pi_\omega^1=\{0,1,3\}$。此外，对任意 $i\in\Pi_\omega$，$\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}/\partial\mathbf f_n^{(i)}$ 还可按下式计算：

$$
\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\mathbf f_n^{(i)}}=\sum_{j=i}^{1}\left(\frac{\partial\mathcal M_{\mathrm{df}}^{\boldsymbol\omega_n}}{\partial\boldsymbol\omega_n}\right)^{\mathsf T}\frac{\partial\boldsymbol\omega_n}{\partial(\mathbf z_{\mathcal B}^n)^{(j)}}\frac{(\mathbf z_{\mathcal B}^n)^{(j)}}{\partial\mathbf f_n^{(i)}}.\tag{46}
$$

### E. 耦合动力学约束

如第 III-D 节所述，根据式 (1b)，需要对扩展平坦输出变量 $\mathbf Z$ 额外施加一项载荷动力学约束：

$$
\dot{\mathbf v}\equiv-g\mathbf e_3+\sum_{n=1}^{N}F_n\boldsymbol\rho_n/m_L.\tag{47}
$$

接下来构造该约束的惩罚函数：

$$
J_d=\mathcal M\!\left(\ddot{\mathbf p}+g\mathbf e_3-\sum_{n=1}^{N}F_n\boldsymbol\rho_n/m_L,\ 0\right).\tag{48}
$$

以 $\mathcal M_{\mathrm{cd}}$ 表示式 (47) 的右端，则 $\mathcal M_{\mathrm{cd}}$ 对 $\mathbf c_m,T_m$ 的梯度计算如下：

$$
\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\mathbf c_{\mathbf p}}=\left(\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\ddot{\mathbf p}}\right)^{\mathsf T}\otimes\ddot{\boldsymbol\beta},\tag{49a}
$$

$$
\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\mathbf c_{m,\boldsymbol\rho_n}}=\left[\left(\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\boldsymbol\rho_n}\right)^{\mathsf T}\frac{\partial\boldsymbol\rho_n}{\partial\boldsymbol\Phi_n}\right]\otimes\boldsymbol\beta,\tag{49b}
$$

$$
\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\mathbf c_{m,F_n}}=\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial F_n}\boldsymbol\beta,\tag{49c}
$$

$$
\begin{aligned}
\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial T_m}
&=\sum_{n=1}^{N}\left[\left(\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\boldsymbol\rho_n}\right)^{\mathsf T}\frac{\partial\boldsymbol\rho_n}{\partial\boldsymbol\Phi_n}\dot{\boldsymbol\Phi}_n+\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial F_n}\dot F_n\right]\\
&\quad+\left(\frac{\partial\mathcal M_{\mathrm{cd}}}{\partial\ddot{\mathbf p}}\right)^{\mathsf T}\dddot{\mathbf p}.
\end{aligned}\tag{49d}
$$

<h3 id="cable-force">F. 缆绳力向量约束</h3>

考虑一个加速度 $\mathbf a$ 与一组使式 (1b) 成立的缆绳力向量 $\mathcal F=\{F_1\boldsymbol\rho_1,\ldots,F_N\boldsymbol\rho_N\}$。若将 $\mathcal F$ 中所有向量绕 $\mathbf a+g\mathbf e_3$ 旋转任意角度 $\phi$，得到新的一组力向量 $\mathcal F'=\{\mathbf R(\phi)F_1\boldsymbol\rho_1,\ldots,\mathbf R(\phi)F_N\boldsymbol\rho_N\}$，则 $\mathbf a$ 和 $\mathcal F'$ 仍满足式 (1b)，其中 $\mathbf R(\phi)\in\mathrm{SO}(3)$ 是旋转矩阵。此外，由式 (1b) 还可知，在各缆绳之间置换这些力向量所得的 $\mathcal F''=\{F_{\sigma(1)}\boldsymbol\rho_{\sigma(1)},\ldots,F_{\sigma(N)}\boldsymbol\rho_{\sigma(N)}\}$ 不会改变载荷动力学，其中 $\sigma:\mathbb Z^+\to\mathbb Z^+$ 为索引置换算子。像 $\mathcal F'$ 和 $\mathcal F''$ 这样的可行集合有无穷多组，使优化变量更易陷入局部最优，导致轨迹不理想。

为减轻局部最优问题、加快优化收敛，我们为各根缆绳划分不同的向量取值范围，把每个力向量的优化限制在其各自的范围内。具体来说，对每个 $n\in\{1,\ldots,N\}$，构造如下向量约束：

$$
0\le\theta_n\le\theta_{\max},\tag{50a}
$$

$$
-\frac{(2n-3)\pi}{N}\le\phi_n\le\frac{(2n-1)\pi}{N},\tag{50b}
$$

其中，$\theta_{\max}$ 是缆绳的最大允许俯仰角。此外，我们还对每根缆绳的张力 $F_n$ 施加约束：

$$
F_{\min}\le F_n\le F_{\max},\tag{51}
$$

其中，$F_{\min},F_{\max}$ 分别为允许的最小、最大缆绳张力。该约束既可防止缆绳松弛，也可防止其张力相对于其他缆绳过大。

<h2 id="optimization">V. 时空轨迹优化</h2>

### A. 系统级路径规划

为给轨迹优化提供合理的初始路径，我们设计了一种系统级全局路径规划方法。将多飞行机器人运输系统（MARTS）简化为一个可移动、可缩放的正棱锥，其侧棱长度等于缆绳长度。如图 4 所示，定义缩放变量 $\gamma$，用来调节正多边形底面的大小。设 $\mathcal C_{\mathrm{rp}}$ 为该正棱锥的构型空间；给定载荷位置 $\mathbf p$ 和 $\gamma$，其中任一构型都可由有序对 $(\mathbf p,\gamma)$ 唯一表示。我们将 $\mathcal C_{\mathrm{rp}}$ 离散化，并采用 $A^*$ 算法求取无碰撞路径。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig43.png"><img src="https://arxiv.org/html/2501.15272v1/Fig43.png" alt="原文图 4" loading="lazy"></a></figure>

**图 4.** 第 V-A 节所提出的系统级路径规划方法示意图。（A）MARTS 的简化构型。（B）通过缩放简化构型来适应不同宽度的通道。

路径上某一构型无碰撞，意味着位于 $\mathbf p$、缩放参数为 $\gamma$ 的整个正棱锥均不与环境中的任何障碍物相交。碰撞检测采用实心、凸且较为保守的正棱锥，而不是仅仅包络整个 MARTS 的紧凑、空心、非凸几何体。这样，将路径上相邻的凸正棱锥取并集，就能构造出一条不受任何障碍物侵入的安全走廊，供后端优化对轨迹进行变形。

### B. 轨迹优化问题的构建

安全敏捷空中运输（SAAT）的轨迹优化问题可表述为：

$$
\min_{\mathbf w,\mathbf T} \mathcal{J}_E
= \int_0^T \|\mathbf p^{(s)}(t)\|^2\,\mathrm dt
+ \lambda_Z\sum_{n=1}^{N}\int_0^T\|\boldsymbol\xi_n^{(s)}(t)\|^2\,\mathrm dt
+\lambda_T T_\Sigma . \tag{52a}
$$

约束条件为：

$$
(\mathbf c,\mathbf T)=\mathcal L(\mathbf w,\mathbf T), \tag{52b}
$$

$$
T_m>0,\qquad \forall m\in[1,\ldots,M], \tag{52c}
$$

$$
\mathbf Z^{[s-1]}(0)=\overline{\mathbf Z}_0, \tag{52d}
$$

$$
\mathbf Z^{[s-1]}(T_\Sigma)=\overline{\mathbf Z}_{T_\Sigma}, \tag{52e}
$$

$$
\mathcal{G}\bigl(\mathbf Z^{[s-1]}(t)\bigr)\preceq\mathbf 0,
\qquad \forall t\in[0,T_\Sigma], \tag{52f}
$$

$$
\mathcal{H}\bigl(\mathbf Z^{[s-1]}(t)\bigr)=\mathbf 0,
\qquad \forall t\in[0,T_\Sigma]. \tag{52g}
$$

其中，$T_\Sigma=\sum_{m=1}^{M}T_m$。代价函数（52a）在轨迹 $\mathbf Z(t)$ 的平滑性与敏捷性之间进行权衡；$\lambda_Z$ 调节飞行机器人相对于载荷运动的平滑性，$\lambda_T$ 是时间正则化参数。式（52b）规定，表征 $\mathbf Z(t)$ 的参数 $\{\mathbf c,\mathbf T\}$ 只能由 $\mathcal C_{\mathrm{MINCO}}$ 所用的稀疏优化变量 $\mathbf w,\mathbf T$ 映射得到。式（52c）保证各段持续时间为正。式（52d）和式（52e）设定轨迹的边界条件。式（52f）表示在整条轨迹上连续施加的不等式约束；式（52g）是额外的等式约束，用来保证平坦输出轨迹 $\mathbf Z(t)$ 符合载荷动力学。

下面给出 $\mathcal{J}_E$ 对 $\mathbf c_m$ 和 $T_m$ 的梯度：

$$
\frac{\partial \mathcal{J}_E}{\partial\mathbf c_{m,\mathbf p}}
=2\left(\int_0^{T_m}\boldsymbol\beta^{(s)}(t)\boldsymbol\beta^{(s)}(t)^{\mathrm T}\,\mathrm dt\right)\mathbf c_{m,\mathbf p}, \tag{53a}
$$

$$
\frac{\partial \mathcal{J}_E}{\partial\mathbf c_{m,\boldsymbol\xi_n}}
=2\lambda_Z\left(\int_0^{T_m}\boldsymbol\beta^{(s)}(t)\boldsymbol\beta^{(s)}(t)^{\mathrm T}\,\mathrm dt\right)\mathbf c_{m,\boldsymbol\xi_n}, \tag{53b}
$$

$$
\frac{\partial \mathcal{J}_E}{\partial T_m}
=\bigl\|\mathbf p^{(s)}(T_m)\bigr\|^2
+\lambda_Z\sum_{n=1}^{N}\bigl\|\boldsymbol\xi_n^{(s)}(T_m)\bigr\|^2+\lambda_T. \tag{53c}
$$

<h3 id="constraint-elimination">C. 约束消除</h3>

式（52f）的不等式与式（52g）的等式要求在轨迹的整个持续时间 $T_\Sigma$ 内成立，因此引入了无穷多个约束，使式（52）所定义的问题难以求解。为简化这一优化问题，我们采用以下方法消除这些约束以及式（52c）的时间约束。

#### 1）向量约束消除

作用于第 $n$ 条缆绳的力向量上的约束（式（50）至式（51））直接针对 $\boldsymbol\xi_n$ 构建。对于每个 $m'\in[1,\ldots,M-1]$，可设计光滑微分同胚 $\mathcal S:\mathbb R\to\mathbb R$，消除对第 $m'$ 段和第 $(m'+1)$ 段轨迹之间第 $m'$ 个连接点处 $\boldsymbol\xi_n^{m'}\in\mathbf w_{m'}$ 所施加的此类约束。具体而言，引入辅助变量 $\boldsymbol\eta_n^{m'}\in\mathbb R^3$；对 $\boldsymbol\xi_n^{m'}$ 的每个分量 $\xi$，取 $\boldsymbol\eta_n^{m'}$ 中相应的分量 $\eta$，按下式映射得到 $\xi$：

$$
\xi=\mathcal S(\eta)=\frac{\xi_{\min}+\xi_{\max}}{2}
+\frac{\xi_{\max}-\xi_{\min}}{\pi}\arctan\eta . \tag{54}
$$

其中，$\xi_{\min}$ 和 $\xi_{\max}$ 分别为 $\xi$ 的下界和上界。$\mathcal S$ 将 $\mathbb R$ 中的值映入区间 $[\xi_{\min},\xi_{\max}]$，所以在 $\mathbb R$ 上任意优化 $\eta$，始终有 $\xi\in[\xi_{\min},\xi_{\max}]$。于是，任意惩罚函数 $\mathcal{J}$ 对 $\eta$ 的梯度可计算为：

$$
\frac{\partial\mathcal{J}}{\partial\eta}
=\frac{\xi_{\max}-\xi_{\min}}{\pi(\eta^2+1)}\frac{\partial\mathcal{J}}{\partial\xi}. \tag{55}
$$

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig6.png"><img src="https://arxiv.org/html/2501.15272v1/Fig6.png" alt="原文图 5" loading="lazy"></a></figure>

**图 5.** 式（54）所定义的微分同胚示意图。（A）选取辅助变量 $\eta_\theta\in\mathbb R$、$\eta_\phi\in\mathbb R$ 的轨迹，再由式（54）求得 $\theta$、$\phi$ 的轨迹。（B）将 $\theta$、$\phi$ 的轨迹代入式（5）求得的 $\boldsymbol\rho_n$ 轨迹，始终可压缩在图中红色的有界扇形区域内。

#### 2）时间约束消除

为消除式（52c）对 $T_m$ 的约束，引入辅助时间向量 $\boldsymbol\tau=[\tau_1,\ldots,\tau_M]^{\mathrm T}\in\mathbb R^M$，并定义如下微分同胚，将 $\tau_m$ 映射为 $T_m$：

$$
T_m=e^{\tau_m}. \tag{56}
$$

如此，在 $\mathbb R$ 上优化 $\tau_m$ 时，始终可保证 $T_m>0$。

#### 3）无穷多个连续时间约束的消除

受文献 [42] 启发，我们采用约束转录，将无穷多个不等式约束转化为有限个约束。为此，引入如下积分型约束：

$$
\mathcal{J}_{\mathcal{G}}^{\int}=\int_0^{T_\Sigma} \mathcal{J}_{\mathcal{G}}\,\mathrm dt\le 0. \tag{57}
$$

由于 $\mathcal{J}_{\mathcal{G}}^{\int}$ 的解析值通常难以求得，改为沿轨迹均匀采样惩罚函数，通过数值求积进行近似：

$$
\mathcal{J}_{\mathcal{G}}^{\int}\approx \mathcal{J}_{\mathcal{G}}^\Sigma=\sum_{m=1}^{M}\mathcal{J}_{\mathcal{G},m}^\Sigma. \tag{58}
$$

其中，第 $m$ 段的近似积分 $\mathcal{J}_{\mathcal{G},m}^\Sigma$ 可计算为：

$$
\mathcal{J}_{\mathcal{G},m}^\Sigma=\frac{T_m}{\kappa}\sum_{k=0}^{\kappa}\bar\omega_k\,
\mathcal{J}_{\mathcal{G}}\bigl(\mathbf Z|_m^{[s-1]}(t_k)\bigr). \tag{59}
$$

$\kappa$ 为每段的采样等分数；按梯形求积公式 [43]，各惩罚函数采样值的系数为 $(\bar\omega_0,\bar\omega_1,\ldots,\bar\omega_{\kappa_i-1},\bar\omega_{\kappa_i})=(1/2,1,\ldots,1,1/2)$，其中 $t_k=(k/\kappa)T_m$。于是，$\mathcal{J}_{\mathcal{G},m}^\Sigma$ 对 $\mathbf c_m$ 和 $T_m$ 的梯度可直接推得：

$$
\frac{\partial \mathcal{J}_{\mathcal{G},m}^\Sigma}{\partial\mathbf c_m}
=\frac{T_m}{\kappa}\sum_{k=0}^{\kappa}\bar\omega_k
\frac{\partial \mathcal{J}_{\mathcal{G}}\bigl(\mathbf Z|_m^{[s-1]}(t_k)\bigr)}{\partial\mathbf c_m}, \tag{60a}
$$

$$
\frac{\partial \mathcal{J}_{\mathcal{G},m}^\Sigma}{\partial T_m}
=\frac{\mathcal{J}_{\mathcal{G},m}^\Sigma}{T_m}
+\frac{T_m}{\kappa^2}\sum_{k=0}^{\kappa} k\bar\omega_k
\frac{\partial \mathcal{J}_{\mathcal{G}}\bigl(\mathbf Z|_m^{[s-1]}(t_k)\bigr)}{\partial t_k}. \tag{60b}
$$

由于与耦合动力学约束（式（47））相关的优化变量 $\mathbf Z$ 有 $3+3\times N$ 个自由度，远多于该约束的三个分量，因此可以构造有限形式的约束 $\mathcal{J}_{\mathcal{H}}^{\int}\le 0$，并仿照式（58）至式（59）近似计算 $\mathcal{J}_{\mathcal{H}}^\Sigma$ 和 $\mathcal{J}_{\mathcal{H},m}^\Sigma$，使轨迹近似满足式（47）。此外，$\mathcal{J}_{\mathcal{H},m}^\Sigma$ 对 $\mathbf c_m$ 和 $T_m$ 的梯度与式（60a）至式（60b）类似，此处从略。

### D. 无约束非线性规划的构建

按照第 V-C.1 节的方法消除向量约束后，复杂环境中安全敏捷空中运输的连续时间惩罚函数可归纳为：

$$
\mathcal{J}_{\mathcal{G}}=\sum_{n=0}^{N}\lambda_{\mathrm{oa}}\mathcal{J}_{\mathrm{oa}}^n
+\sum_{\upsilon\in\Upsilon}\sum_{n=1}^{N}\lambda_\upsilon \mathcal{J}_\upsilon^n
+\lambda_{\mathrm{ra}}\mathcal{J}_{\mathrm{ra}}, \tag{61a}
$$

$$
\mathcal{J}_{\mathcal{H}}=\lambda_d \mathcal{J}_d, \tag{61b}
$$

其中，下标集合定义为 $\Upsilon=\{\mathbf v,\mathbf f,\vartheta,\boldsymbol\omega\}$。$\lambda_{\mathrm{oa}}$、$\lambda_{\mathrm{ra}}$、$\lambda_{\mathbf v}$、$\lambda_{\mathbf f}$、$\lambda_\vartheta$ 和 $\lambda_{\boldsymbol\omega}$ 为预设的惩罚函数权重。此外，用辅助稀疏参数 $\{\boldsymbol\varpi,\boldsymbol\tau\}$ 替代实际的稀疏轨迹参数 $\{\mathbf w,\mathbf T\}$。其中，$\boldsymbol\varpi=(\boldsymbol\varpi_1,\ldots,\boldsymbol\varpi_{M-1})^{\mathrm T}\in\mathbb R^{(4N+3)\times(M-1)}$；对任意 $m'\in[1,\ldots,M-1]$，都有 $\boldsymbol\varpi_{m'}\in\mathbb R^{4N+3}$，可写为 $\boldsymbol\varpi_{m'}=((\mathbf p^{m'})^{\mathrm T},(\boldsymbol\eta_1^{m'})^{\mathrm T},\psi_1^{m'},\ldots,(\boldsymbol\eta_N^{m'})^{\mathrm T},\psi_N^{m'})^{\mathrm T}$。

接着，利用第 V-C.3 节介绍的约束消除方法，将式（52）定义的原优化问题转化为无约束优化问题：

$$
\min_{\boldsymbol\varpi,\boldsymbol\tau}\ \mathcal{J}_E
+\sum_{m=1}^{M}\bigl(\mathcal{J}_{\mathcal{G},m}^\Sigma+\mathcal{J}_{\mathcal{H},m}^\Sigma\bigr). \tag{62}
$$

借助 $\mathcal C_{\mathrm{MINCO}}$ 提供的快速时空变形，可以高效求解此问题。如图 2 所示，每次变形包含两个过程。在正向轨迹生成过程中，先从 $\{\boldsymbol\varpi,\boldsymbol\tau\}$ 映射得到 $\{\mathbf w,\mathbf T\}$，再利用 $\mathcal C_{\mathrm{MINCO}}$ 中的带状矩阵 PLU 分解求解式（18），由 $\{\mathbf w,\mathbf T\}$ 得到 $\{\mathbf c,\mathbf T\}$。在反向梯度传播过程中，$\mathcal C_{\mathrm{MINCO}}$ 复用已经求得的 PLU 分解，避免对一个 $2sM$ 维矩阵求逆，将梯度 $\{\partial\mathcal{J}/\partial\mathbf c,\partial\mathcal{J}/\partial\mathbf T\}$ 先传播为 $\{\partial\mathcal{J}/\partial\mathbf w,\partial\mathcal{J}/\partial\mathbf T\}$，再进一步传播为 $\{\partial\mathcal{J}/\partial\boldsymbol\varpi,\partial\mathcal{J}/\partial\boldsymbol\tau\}$。上述两个过程的时空计算复杂度均为线性。因此，更新 $\{\boldsymbol\varpi,\boldsymbol\tau\}$ 即可实现快速的轨迹时空变形。

<h2 id="control">VI. 敏捷运输控制方案</h2>

本文提出了一种用于实现敏捷运输的鲁棒分布式控制方案，其架构见图 2 底部。本节在符号的上标或下标中加入 $n$，用来指明该符号对应第 $n$ 个飞行机器人；为简洁起见，图 2 省略了 $n$。本方案不再像文献 [29]–[32] 那样依赖对载荷和缆绳的状态测量，也不像文献 [27]–[32] 那样对载荷实施闭环控制，而是对每个飞行机器人分别实施闭环控制。也就是说，飞行机器人的控制律不考虑载荷的位置误差和速度误差，从而从根本上避免由载荷控制律引起的系统振荡以及由控制信号传输引入的时延。

采用增量非线性动态逆（INDI）来估计各条缆绳张力的方向和大小，因此无需额外布置张力传感器或姿态传感器来测量这些量，还可以在线估计未知的载荷质量。计算平坦性映射时，同时利用缆绳力向量的实际估计值与规划轨迹，进而得到期望状态。由于 INDI 始终对缆绳实际施加的力进行补偿，因此，即使不可避免的系缆点偏差和载荷质量估计误差引起载荷绕缆绳系点摆动，使实际轨迹偏离规划轨迹，该控制方案也能保持鲁棒性。下面分别说明该方案中的外环轨迹跟踪控制器和内环几何姿态控制器。

### A. 外环控制器

在推导控制律之前，首先利用电机转速（RPM），即 $r_{n,1},\ldots,r_{n,4}$，通过混控矩阵估计第 $n$ 个飞行机器人的实际质量归一化推力 $f_n$ 和控制力矩 $\boldsymbol\tau_n$。

在外环中，将各飞行机器人所受的外力（例如缆绳施加的实际张力和气动阻力）作为一个整体处理。第 $n$ 个飞行机器人的前馈轨迹跟踪控制律为：

$$
\mathbf a_{n,c}=K_p(\mathbf p_{n,d}-\mathbf p_n)
+K_v(\mathbf v_{n,d}-\mathbf v_n)+\mathbf a_{n,d}. \tag{63}
$$

按照 INDI 原理，能够实现 $\mathbf a_{n,c}$ 的质量归一化推力向量指令 $\mathbf f_{n,c}$ 可由以下增量关系求得：

$$
\mathbf f_{n,c}=\mathcal{FL}(f_n\mathbf z_{\mathcal B}^{n})
+\mathbf a_{n,c}-\mathcal{FL}(\mathbf a_n), \tag{64}
$$

其中，$\mathcal{FL}(\cdot)$ 为低通滤波器。于是，质量归一化推力指令 $f_{n,c}$ 及其方向单位向量 $\mathbf z_{\mathcal B,c}^{n}$ 为：

$$
f_{n,c}=\|\mathbf f_{n,c}\|_2,\qquad
\mathbf z_{\mathcal B,c}^{n}=\mathcal N(\mathbf f_{n,c}). \tag{65}
$$

此外，将式（2b）改写如下，即可估计第 $n$ 条缆绳对第 $n$ 个飞行机器人施加的张力 $-\widetilde{F_n\boldsymbol\rho_n}$：

$$
-\widetilde{F_n\boldsymbol\rho_n}
=-m_n\bigl(\mathcal{FL}(\mathbf a_n)-g\mathbf e_3
+\mathcal{FL}(f_n\mathbf z_{\mathcal B}^{n})\bigr). \tag{66}
$$

由此可估计第 $n$ 条缆绳张力的大小 $F_n$ 和方向向量 $\boldsymbol\rho_n$：

$$
\widetilde{F_n}=\bigl\|\widetilde{F_n\boldsymbol\rho_n}\bigr\|_2,\qquad
\widetilde{\boldsymbol\rho_n}=\mathcal N\bigl(\widetilde{F_n\boldsymbol\rho_n}\bigr). \tag{67}
$$

需要指出的是，$-\widetilde{F_n\boldsymbol\rho_n}$ 不仅包含第 $n$ 条缆绳的张力，也包含飞行机器人受到的风力、气动阻力等扰动。

### B. 内环控制器

在内环中，由于通常无法将缆绳精确系在飞行机器人的质心处，因此也用 INDI 补偿缆绳不可避免地引入的外力矩。根据期望偏航角 $\psi_{n,d}$ 和推力方向单位向量，采用霍普夫纤维化给出的旋转分解重构期望姿态 $\mathbf q_{n,d}$：

$$
\mathbf q_{n,d}=\mathbf q_{\mathbf z_{\mathcal B,c}^{n}}\odot\mathbf q_{\psi_{n,d}}. \tag{68}
$$

再计算表示期望姿态 $\mathbf q_{n,d}$ 与当前姿态 $\mathbf q_n$ 之间相对旋转的四元数 $\mathbf q_{n,e}$：

$$
\mathbf q_{n,e}=\mathbf q_n^{-1}\odot\mathbf q_{n,d}. \tag{69}
$$

$\mathbf q_{n,e}$ 表示绕轴 $\boldsymbol\iota_n=(q_{n,e}^x,q_{n,e}^y,q_{n,e}^z)^{\mathrm T}$ 的旋转，因而定义向量 $\boldsymbol\Theta_{n,e}$ 来描述该旋转：

$$
\boldsymbol\Theta_{n,e}=2\arccos(q_{n,e}^w)\,\mathcal N(\boldsymbol\iota_n). \tag{70}
$$

接下来，姿态跟踪控制律 $\dot{\boldsymbol\omega}_{n,c}$ 设计如下：

$$
\dot{\boldsymbol\omega}_{n,c}=K_{\boldsymbol\Theta}\boldsymbol\Theta_{n,e}
+K_{\boldsymbol\omega}\boldsymbol\omega_{n,e}
+K_I\int\boldsymbol\omega_{n,e}\,\mathrm dt
+\dot{\boldsymbol\omega}_{n,d}, \tag{71}
$$

其中，机体角速度误差 $\boldsymbol\omega_{n,e}$ 可由下式计算：

$$
\boldsymbol\omega_{n,e}=\mathbf q_n^{-1}\odot\mathbf q_{n,d}\odot\boldsymbol\omega_{n,d}
-\mathcal{FL}(\boldsymbol\omega_n). \tag{72}
$$

注意，期望机体角速度 $\boldsymbol\omega_{n,d}$ 是根据式（15a）至式（15c）、利用来自轨迹的状态计算得到的；但在用式（9）计算 $\mathbf z_{\mathcal B}^{n}$ 和用式（16a）计算其导数时，需要用估计值 $\widetilde{F_n}$、$\widetilde{\boldsymbol\rho_n}$ 替代 $F_n$、$\boldsymbol\rho_n$。根据 INDI 原理，力矩指令的增量形式为：

$$
\boldsymbol\tau_{n,c}=\mathcal{FL}(\boldsymbol\tau_n)
+\mathbf J_n\bigl(\dot{\boldsymbol\omega}_{n,c}-\dot{\boldsymbol\omega}_n\bigr). \tag{73}
$$

需要指出的是，对 $\mathbf a_n$、$f_n\mathbf z_{\mathcal B}^{n}$、$\boldsymbol\omega_n$ 和 $\boldsymbol\tau_n$ 使用的低通滤波器均设为同一截止频率 $\mathrm{cof}$。

<h3 id="mass-estimation">C. 载荷质量估计</h3>

将载荷吊起后，使 MARTS 稳定在一个预设位置。随后，利用各飞行机器人对自身所系缆绳力向量的有限序列估计值，按下式估计载荷质量：

$$
\widetilde{m_L}=\sum_{n=1}^{N}\sum_{w=1}^{W}\frac{\widetilde{F_n\boldsymbol\rho_n}\mathclose{|}_{w,3}}{W}. \tag{74}
$$

其中，$\widetilde{F_n\boldsymbol\rho_n}\mathclose{|}_{w,3}$ 表示序列中对 $F_n\boldsymbol\rho_n$ 的第 $w$ 次估计的 $z$ 向分量，$W$ 为序列中的估计次数。

**表 II. 仿真与实验的参数设置**

| 类别 | 参数 | 取值 |
| --- | --- | --- |
| 系统 | $m_i$ | $320\,\mathrm{g}$ |
| | $J_i$ | $\operatorname{diag}(4.463,4.725,5.340)\times10^{-4}\,\mathrm{kg\cdot m^2}$ |
| | $l$ | $1.2\,\mathrm{m}$ |
| 规划 | $d_{\mathrm{oa}}^{L}$ | $0.2\,\mathrm{m}$ |
| | $d_{\mathrm{oa}}^{Q}$ | $0.3\,\mathrm{m}$ |
| | $d_{\mathrm{oa}}^{c}$ | $0.2\,\mathrm{m}$ |
| | $K$ | $7$ |
| | $d_s$ | $0.2\,\mathrm{m}$ |
| | $v_{\max}$ | $6.0\,\mathrm{m/s}$ |
| | $f_{\max}$ | $30\,\mathrm{N/kg}$ |
| | $\vartheta_{\max}$ | $1.05\,\mathrm{rad}$ |
| | $\omega_{\max}$ | $2.7\,\mathrm{rad/s}$ |
| | $\theta_{\max}$ | $1.0\,\mathrm{rad}$ |
| | $F_{\min}$ | $0.24\,\mathrm{N}$ |
| | $F_{\max}$ | $2.4\,\mathrm{N}$ |
| | $\lambda_T$ | $2000.0$ |
| | $\lambda_z$ | $0.3$ |
| | $\lambda_{\mathrm{oa}}$ | $10000.0$ |
| | $\lambda_{\mathrm{ra}}$ | $10000.0$ |
| | $\lambda_v$ | $1000.0$ |
| | $\lambda_\tau$ | $1000.0$ |
| | $\lambda_\omega$ | $1000.0$ |
| | $\lambda_\vartheta$ | $1000.0$ |
| | $\lambda_\varsigma$ | $10000.0$ |
| 控制 | $\mathrm{cof}$ | $20\,\mathrm{Hz}$ |
| | $W$ | $1000$ |
| | $K_p$ | $\operatorname{diag}(12.0,12.0,3.0)$ |
| | $K_v$ | $\operatorname{diag}(4.0,4.0,2.0)$ |
| | $K_{\boldsymbol\Theta}$ | $\operatorname{diag}(70.0,100.0,19.0)$ |
| | $K_{\boldsymbol\omega}$ | $\operatorname{diag}(10.0,12.0,3.0)$ |
| | $K_I$ | $\operatorname{diag}(0.0,0.0,0.3)$ |

<h2 id="simulation">VII. 基准对比与仿真</h2>

本节通过基准对比与仿真，验证所提轨迹规划方案能否在复杂环境中实现安全敏捷空中运输。首先，将本方案与一种先进规划器进行比较，从响应速度和轨迹质量两方面分析性能（第 VII-A 节）。随后开展消融实验（第 VII-B 节），验证施加于缆绳的向量约束（式 (50)）对避免不理想的局部最优轨迹不可或缺。

轨迹优化和可视化均在一台搭载 Intel Core i5-10300H（2.5 GHz）处理器的笔记本电脑上完成，不依赖任何硬件加速。本文方法使用 C++11 实现。下述基准对比与仿真以及第 VIII 节实物实验所用的重要参数见表 II。

### A. 基准对比

本文选用 Wahba 等人 [26] 提出的一种先进的 MARTS 载荷运输运动规划器作为对照。该规划器考虑运动学与动力学约束，使用柔性碰撞库（Flexible Collision Library，FCL）[44] 进行碰撞检测，并基于 Crocoddyl [46] 中的微分动态规划 [45] 求解器实现。

第一个实验比较两种方法优化所得的轨迹质量。我们构建三个半径均为 18 m 的圆形环境，障碍物密度分别为稀疏、中等和密集。中等密度环境如图 6 所示。以圆形环境的中心为起点，在半径 21 m 的圆周上均匀选取 36 个目标点，分别用两种方法为这 36 个目标规划轨迹。两种方法所考虑的约束采用相同的界限，见表 II。若规划器生成了动力学可行的轨迹，则此次优化记为成功。对每种障碍物密度，我们均采用由三台飞行机器人组成的 MARTS，对比两种方法在上述 36 次规划中的成功率及轨迹平均长度。

**表 III　两种方法的性能比较**

| 障碍物密度 | 方法 | 成功率（%） | 平均轨迹长度（m） |
|---|---|---:|---:|
| 稀疏 | Wahba 等人的方法 | 83.3 | 22.069 |
| 稀疏 | 本文方法 | 100 | 21.422 |
| 中等 | Wahba 等人的方法 | 66.8 | 23.477 |
| 中等 | 本文方法 | 100 | 21.568 |
| 密集 | Wahba 等人的方法 | 44.5 | 25.282 |
| 密集 | 本文方法 | 100 | 22.211 |

从表 III 可以看出，随着障碍物密度增加，Wahba 等人的方法成功率显著下降，而本文方法仍保持较高的成功率。我们发现，在障碍物密集的环境中，Wahba 等人的方法容易陷入动力学上不可行的局部最优解，导致规划失败。图 6 对比了两种方法在中等密度环境中成功生成的部分轨迹。相较于 Wahba 等人的方法，本文方法借助 $\mathcal C_{\mathrm{MINCO}}$ 的时空变形能力，可以生成更短的轨迹，在密集环境中尤为明显。此外，Wahba 等人的方法所生成的轨迹存在明显的急转点，而本文方法生成的轨迹更加平滑。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig44.png"><img src="https://arxiv.org/html/2501.15272v1/Fig44.png" alt="原文图 6" loading="lazy"></a></figure>

**图 6　两种方法在中等障碍物密度环境中优化所得的部分轨迹。** 图中标出了优化后的轨迹、箱形障碍物和圆柱形障碍物。

第二个实验检验系统包含不同数量的飞行机器人时两种方法的响应速度，实验在中等障碍物密度环境中进行。两种规划方法的决策变量和约束数量均随飞行机器人数量线性增加。不过，本方法的轨迹优化时间比 Wahba 等人的方法少两个数量级。轨迹优化耗时随飞行机器人数量变化的曲线见图 7。从理论上看，Wahba 等人的方法耗时按飞行机器人数量的三次方增长，而本文规划器的耗时近似线性增长。这是因为在每次优化迭代中，约束评估和罚函数计算的用时随飞行机器人数量线性增长，而轨迹生成的耗时几乎不变（即图 2 所示的 $\varpi^*,\tau^*\to\boldsymbol c,\boldsymbol T$）。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig40.svg"><img src="https://arxiv.org/html/2501.15272v1/Fig40.svg" alt="原文图 7" loading="lazy"></a></figure>

**图 7　两种方法的响应速度比较。**

### B. 消融实验

式 (50) 的缆绳向量约束，把三台飞行机器人及各自所连接的缆绳分别限制在三个区域内，如图 8A 右下角所示。在本实验中，点 O 和点 E 分别为载荷轨迹的起点和目标点，A、B、C 是载荷轨迹必须经过的固定航点。带向量约束的规划方案得到拓扑结构简单的最优轨迹（图 8A），而不带向量约束的方案则陷入局部最优，生成了拓扑结构复杂的轨迹（图 8B）。两条轨迹的主要区别在于：在图 8B 的 D′ 点，红色和蓝色飞行机器人的相对位置已不同于起点 O 或目标点 E 的相对位置；而在图 8A 的 D 点，三台飞行机器人仍保持与起点 O 和目标点 E 一致的相对位置关系。

图 8B 出现局部最优的主要原因是，缆绳力向量有无穷多种组合能使轨迹满足载荷动力学（式 (1b)）。规划器为了过快地降低载荷动力学的违背程度 $J_d$，剧烈改变了飞行机器人的轨迹，使缆绳力向量落入不理想的组合，并抬高了轨迹能量代价 $J_E$，使两项代价进入一种平衡。此时，若进一步降低 $J_E$，就会增加动力学约束违背程度，从而陷入这个局部最优。向量约束通过限制缆绳力向量的可能组合，约束了轨迹变形的幅度，大为缓解了陷入局部最优的问题。

> 译注：原文在解释这一权衡时将两项代价均写为 $J_E$；此处根据上下文将随之上升的代价理解为 $J_d$。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig27.png"><img src="https://arxiv.org/html/2501.15272v1/Fig27.png" alt="原文图 8" loading="lazy"></a></figure>

**图 8　式 (50) 所定义的缆绳向量约束的消融实验。**（A）加入约束时优化得到的轨迹；（B）不加入约束时优化得到的轨迹。

<h2 id="experiments">VIII. 实物实验</h2>

### A. 系统配置

为开展实物实验，我们搭建了一个由三台飞行机器人组成的 MARTS，如图 10 所示。每台飞行机器人重 320 g，轴距 140 mm，配备 NVIDIA Jetson Orin NX 机载计算机、Kakute H7 MINI 飞行控制器和 Wi-Fi 模块。飞控烧录了 APM 固件，以获取电机转速。系统通过扩展卡尔曼滤波（EKF）融合动作捕捉系统与惯性测量单元（IMU）的信息，估计每台飞行机器人的里程计状态。IMU 频率设为 333 Hz，里程计估计和飞行控制（含内、外环）等软件模块都以这一频率在 NX 机载计算机上实时运行。优化后的轨迹通过广播网络传送给各台飞行机器人。对于复杂环境中的实验，我们预先使用激光雷达–惯性里程计框架 FAST-LIO2 获取点云数据，再构建欧氏有符号距离场（ESDF）。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig26.png"><img src="https://arxiv.org/html/2501.15272v1/Fig26.png" alt="原文图 10" loading="lazy"></a></figure>

**图 10　由三台飞行机器人组成的 MARTS。** 图中标出了 Wi-Fi 贴片天线、LED 灯带、缆绳、配重、LED 灯、机载计算机和飞控、电池等部件。

### B. 敏捷运输控制方案验证

我们从四个方面验证控制方案的性能。首先，评估载荷质量的估计精度。其次，逐步提高轨迹的敏捷程度，直到任一飞行机器人的电机平均转速接近上限，并评估跟踪误差。第三，测试控制方案能否应对实际运输中常见的载荷模型不确定性。最后，验证准确估计和补偿缆绳力是否必要。四种实验场景如下。

#### 1）场景一：载荷质量估计

事先通常无法准确得知载荷质量。实验中选取五种不同质量的载荷，由 MARTS 将载荷吊离地面，随后令各台飞行机器人稳定在预设悬停位置。按第 VI-C 节的式 (74)，对每种载荷进行 10 次质量估计，结果如图 11 所示，估计误差均不超过 8%。本文使用固定推力系数估计飞行机器人的实际推力，因此在不同转速下会有推力估计误差。实际推力估计误差、电机转速测量误差，以及悬停时载荷沿 $z_I$ 轴仍存在的微小加速度，是造成载荷质量估计误差的主要原因。实验结果表明，所提方法能够近似估计载荷的质量。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig39.svg"><img src="https://arxiv.org/html/2501.15272v1/Fig39.svg" alt="原文图 11" loading="lazy"></a></figure>

**图 11　五种不同载荷的质量估计结果。**

#### 2）场景二：飞行机器人接近推力上限时的敏捷运输

接下来，我们验证所提控制方案能否使 MARTS 发挥最大机动能力。MARTS 的机动上限主要取决于载荷能够达到的最大加速度。为此，我们生成图 9A 所示的一类敏捷轨迹。系统在沿轨迹进入小圆之前，需要先加速到一定速度，才能产生较大的向心加速度。缩短轨迹用时，可以进一步提高圆周段的加速度。实验分别使用 100 g、150 g 和 200 g 的砝码作为载荷。对于每个砝码，我们根据实际表现尽可能提高轨迹的加速度，直到系统中任一飞行机器人在轨迹上的瞬时电机平均转速峰值接近 24,000 rpm（不带载荷悬停仅需 13,600 rpm）。转速再升高可能导致电池电压骤降，引发坠毁。

所规划轨迹的最大速度和最大加速度见表 IV。每条轨迹重复执行 5 次，用于计算轨迹跟踪的均方根误差（RMSE）。结果表明，即使飞行机器人的推力接近实际硬件上限，所提控制方案仍能成功跟踪敏捷轨迹。此外，载荷质量越大，MARTS 能达到的机动程度越低。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig33.png"><img src="https://arxiv.org/html/2501.15272v1/Fig33.png" alt="原文图 9" loading="lazy"></a></figure>

**图 9　自由空间中跟踪敏捷轨迹的控制结果。** 轨迹的敏捷程度接近 MARTS 能成功执行的上限。（A）敏捷运输轨迹的连续实拍画面，红线代表载荷轨迹，其余三条曲线代表三台飞行机器人的轨迹；（B）在第 2 台飞行机器人的轨迹上分别显示其瞬时速度、倾角和 RMSE；（C）轨迹跟踪结果，包括位置、速度、加速度、姿态、机体角速度和旋翼转速。图中用不同颜色的曲线区分期望状态和实际状态。

**表 IV　MARTS 运输不同质量砝码时的最大敏捷性测试**

| 载荷质量 | 指标 | 测试 1 | 测试 2 | 测试 3 | 测试 4 |
|---|---|---:|---:|---:|---:|
| 100 g | 最大速度（m/s） | 4.4 | 4.5 | 4.55 | 4.6 |
| 100 g | 最大加速度（m/s²） | 9.104 | 9.126 | 9.175 | 9.184 |
| 100 g | RMSE（cm） | 4.634 | 4.916 | 5.261 | 6.406 |
| 150 g | 最大速度（m/s） | 4.0 | 4.1 | 4.15 | 4.2 |
| 150 g | 最大加速度（m/s²） | 7.278 | 7.859 | 7.942 | 8.443 |
| 150 g | RMSE（cm） | 4.412 | 4.569 | 5.454 | 6.209 |
| 200 g | 最大速度（m/s） | 3.6 | 3.7 | 3.75 | 3.8 |
| 200 g | 最大加速度（m/s²） | 5.749 | 6.126 | 6.292 | 6.458 |
| 200 g | RMSE（cm） | 4.553 | 5.042 | 5.288 | 5.574 |

#### 3）场景三：缆绳力补偿对比

本实验评估每台飞行机器人的外环控制中，准确估计和补偿缆绳力对控制误差的影响。作为对照，我们用轨迹给出的参考力替代所提方案中基于增量非线性动态逆（INDI）的精确力补偿。我们规划了四条最大速度不同的轨迹，然后用两种控制方案分别沿每条轨迹运输同一个 100 g 砝码，各执行 5 次。表 V 给出了两种方案在各条轨迹上的最大误差（MAXE）和 RMSE。

使用参考力的对照方案，其 RMSE 和 MAXE 都比所提方案更大，甚至无法成功执行最大加速度为 9.1 m/s² 的轨迹。对照方案中，不可避免的载荷跟踪误差会让实际缆绳力周期性偏离参考力，造成飞行机器人位置振荡，进而使载荷跟踪精度进一步下降。所提控制方案能够准确补偿实际缆绳力，因而能有效避免这种振荡。实验由此验证了在敏捷运输控制中，以基于 INDI 的精确力补偿取代轨迹参考力的重要性。

**表 V　力补偿消融实验**

| 最大加速度（m/s²） | INDI：RMSE（cm） | INDI：MAXE（cm） | 参考力：RMSE（cm） | 参考力：MAXE（cm） |
|---:|---:|---:|---:|---:|
| 4.9 | 3.910 | 7.141 | 7.898 | 11.713 |
| 6.3 | 4.129 | 7.449 | 8.214 | 14.667 |
| 7.7 | 4.383 | 9.315 | 8.435 | 17.399 |
| 9.1 | 4.674 | 10.267 | — | — |

#### 4）场景四：对载荷不确定性的鲁棒性

载荷质量的估计总是存在一定误差，载荷绕缆绳连接点不可避免的摆动也会带来不确定性。我们测试了所提控制方案对此的鲁棒性。实验分别使用砝码、快递纸箱和水瓶作为载荷，三者质量均为 200 g。先以 200 g 为载荷质量规划一条轨迹，记为 ±0%；再分别将 200 g 增减 10%、20% 和 30%，以模拟质量估计不准的情形，并规划另外六条轨迹。调整优化参数，使这七条轨迹的最大速度均为 3.5 m/s。每种载荷沿每条轨迹运行 5 次，用于计算 RMSE。

所有实验中，缆绳都无法严格连接在载荷的质心处，且所有载荷均非质点，因此载荷绕连接点的摆动不可避免。表 VI 列出了各组测试的 RMSE。从 ±0% 一列可以看出，水瓶和纸箱的 RMSE 均大于砝码，说明非质点载荷不可避免的摆动确实降低了控制精度。此外，对这三种载荷而言，RMSE 随载荷质量估计误差增大而上升。尽管如此，MARTS 仍能使用这些基于不准确质量所规划的轨迹成功运输各类载荷，验证了所提控制方案对载荷不确定性的鲁棒性。

**表 VI　不同载荷在质量估计存在偏差时的 RMSE（cm）**。括号内的百分比为相对基准工况（砝码、无质量偏差）的增幅。

| 载荷 | 质量估计偏差方向 | ±0% | ±10% | ±20% | ±30% |
|---|---|---:|---:|---:|---:|
| 砝码 | 高估 | 4.472 | 4.563 | 4.747 | 4.897（↑9.5%） |
| 砝码 | 低估 | 4.472 | 4.804 | 4.867 | 5.158（↑15.3%） |
| 纸箱 | 高估 | 4.935（↑10.4%） | 5.243 | 5.424 | 5.493（↑22.8%） |
| 纸箱 | 低估 | 4.935（↑10.4%） | 5.054 | 5.142 | 5.450（↑21.9%） |
| 水瓶 | 高估 | 5.039（↑12.7%） | 5.227 | 5.386 | 5.575（↑24.7%） |
| 水瓶 | 低估 | 5.039（↑12.7%） | 5.132 | 5.383 | 5.499（↑23.0%） |

### C. 多场景系统方案验证

我们进一步构建了多种场景，分别验证 MARTS 在复杂环境中进行敏捷运输的安全性、在狭窄空间中的机动能力，以及轨迹规划的响应速度。具体如下。

#### 1）连续 S 形弯道

如图 1B 所示，实验环境中设置了多个连续的 S 形弯道。规划器仅用 162 ms 就生成了一条长 24.43 m 的安全敏捷轨迹。MARTS 吊运 200 g 载荷，平稳通过这些连续弯道并抵达目标点，全程未与障碍物碰撞。实验验证了规划方案实时生成安全敏捷轨迹的能力。

#### 2）狭窄间隙

实验设置了一道宽 1 m 的狭窄间隙，小于 MARTS 的初始横向尺寸 1.6 m。规划方案通过优化各根缆绳的方向来缩小系统的横向尺寸，使系统安全通过。如图 12 所示，实验表明，规划方案能通过调整 MARTS 的构型来生成既敏捷又安全的轨迹，提高系统对狭窄空间的适应能力，也验证了所规划轨迹的敏捷性。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig46.png"><img src="https://arxiv.org/html/2501.15272v1/Fig46.png" alt="原文图 12" loading="lazy"></a></figure>

**图 12　MARTS 穿过狭窄间隙。**（A）仿真展示了通过调整飞行机器人之间的相对位置而得到的完整无碰撞轨迹；（B）经过间隙瞬间的 RViz 俯视图；（C）与（B）对应的实拍画面；（D）优化轨迹的 RViz 侧视图；（E）与（D）对应的连续实拍画面。

#### 3）目标变更时的紧急重规划

在很多任务中，重规划的响应速度对任务效率至关重要。为了验证所提规划方案的响应速度，我们设置了如图 13A 所示的紧急重规划场景。测试分为五步：

1. 选定点 E 为目标，生成轨迹 $\widehat{OE}$。
2. MARTS 沿 $\widehat{OE}$ 飞行；载荷抵达点 A 时，将目标改为点 F。
3. 规划模块以旧轨迹上比 A 点晚 100 ms 的点 C 对应的状态为初始状态，重新规划轨迹。
4. MARTS 继续沿原来通往 E 的轨迹飞行，在点 B 收到新的轨迹 $\widehat{CF}$。
5. 到达点 C 时，MARTS 从轨迹 $\widehat{OE}$ 切换至 $\widehat{CF}$。

得益于实时规划能力，规划模块仅用 72 ms 就完成了重规划，因而为系统绕开障碍物留出了更大的安全距离。与此同时，所生成的轨迹足够敏捷，让 MARTS 能够通过幅度较大的机动绕过障碍，在有限的安全距离内成功切换轨迹的拓扑结构，进一步提高运输效率。图 13C–D 展示了这次机动。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig22.png"><img src="https://arxiv.org/html/2501.15272v1/Fig22.png" alt="原文图 13" loading="lazy"></a></figure>

**图 13　MARTS 转向新目标时的紧急重规划。**（A）实物实验及 MARTS 的飞行轨迹；（B）紧急重规划的仿真示意图；（C）点 D 对应帧中的 MARTS 局部放大图；（D）紧急重规划仿真示意图的侧视图。

#### 4）连续重规划

最后，为进一步验证规划方案的重规划响应速度，我们围绕障碍物依次选取 A、B、C、D 作为 MARTS 的目标，构成如图 14 所示的连续重规划场景。每次重规划均在 50–80 ms 内完成，在点 A′、B′、C′ 更换轨迹时保持状态连续，实现平滑切换。本实验和上一项实验共同验证了所提规划方案的响应速度。更多细节见[实验视频](https://youtu.be/deD2wD673iI)。

<figure class="paper-figure"><a href="https://arxiv.org/html/2501.15272v1/Fig23.png"><img src="https://arxiv.org/html/2501.15272v1/Fig23.png" alt="原文图 14" loading="lazy"></a></figure>

**图 14　MARTS 面向新目标的连续重规划。**（A）实物实验的连续画面；（B）连续重规划仿真示意图；（C）面向第一个目标 A 的轨迹 $\widehat{OA}$；（D）面向第二个目标 B 的重规划轨迹 $\widehat{A'B}$；（E）面向第三个目标 C 的重规划轨迹 $\widehat{B'C}$；（F）面向第四个目标 D 的重规划轨迹 $\widehat{C'D}$。

<h2 id="conclusion">IX. 结论</h2>

本文推导了 MARTS 中飞行机器人的平坦性映射，在推导中考虑了飞行机器人与载荷之间的动力学耦合，以及缆绳带来的运动学约束。我们提出了一套实时轨迹规划方案，可在复杂环境中为 MARTS 生成安全、敏捷且动力学可行的轨迹；还提出了一套鲁棒的分布式控制方案，即使载荷存在不确定性，也无需对载荷进行闭环控制或测量载荷和缆绳的状态，即可跟踪敏捷轨迹。最后，我们搭建了一套由三台飞行机器人组成的实物系统，通过充分的仿真和实物实验验证了规划器与控制方案的有效性，展示了这套方法的实际应用潜力。

<h2 id="qa">阅读问答</h2>

以下问答按论文的符号和公式编号整理。每个问题可单独展开。

<details class="review-details qa-item" id="qa-cable"><summary><strong>缆绳力为什么要限幅、限方向？微分同胚到底消去了什么？</strong></summary>

想象三架飞行机器人共吊一件载荷。载荷所需的合力确定以后，分到每根绳上的力仍有多种组合。若只要求合力正确，优化器可能试出几根绳子朝相近方向拉、某根绳子的张力过小等不理想构型。论文用式 (50)–(51) 限制每根绳的方向和张力：方位角给各机划分大致扇区，仰角与张力各自有范围。这样做改变了**允许搜索的构型**，但并不证明能找到全局最优，也不能代替避碰约束。

式 (54) 改变的是**优化器使用的坐标**。对连接点上的单个有界分量，令

$$
\xi=\frac{\xi_{\min}+\xi_{\max}}2+\frac{\xi_{\max}-\xi_{\min}}{\pi}\arctan\eta,\qquad \eta\in\mathbb R.
$$

例如，若上下界是 2 和 6，取 $\eta=0$ 得 4，取 $\eta=1$ 得 5，取 $\eta=-1$ 得 3。再大的有限 $\eta$ 也不会让结果超过 6；数学上，这个映射的值域是开区间，端点只能无限逼近。优化器可以自由更新 $\eta$，生成的连接点分量 $\xi$ 却自动合规，这就是「消去」的含义。式 (55) 只是链式法则：把对 $\xi$ 的梯度乘上 $\mathrm d\xi/\mathrm d\eta$。论文在内部连接点上做这个换元，段内多项式并不会因此自动满足同一个界。

</details>

<details class="review-details qa-item" id="qa-flat-output"><summary><strong>为什么选载荷位置、缆绳力和偏航角？式 (6)–(7) 为什么多留一根绳的变量？</strong></summary>

判断一组量能不能作平坦输出，可以沿动力学「倒着算」：已知这些量及有限阶时间导数，能否恢复系统的状态和输入，而无须从初始状态沿动力学积分？选法并不唯一，但不能随意删掉一个量后仍假定可重构。

- **载荷位置 $\mathbf p$** 给出载荷怎么走。对它求两次导数，就知道缆绳必须提供怎样的合力：$m_L(\ddot{\mathbf p}+g\mathbf e_3)$。
- **缆绳变量 $\boldsymbol\xi_n=(\theta_n,\phi_n,F_n)^{\mathsf T}$** 记录方向和张力。方向确定后，式 (4) 给出无人机位置；方向和张力一起决定缆绳施力。若已知其余 $N-1$ 根绳的力，最后一根的力等于所需合力减去前面各根的力之和。
- **偏航角 $\psi_n$** 补上姿态信息。推力方向只确定机身的 $z$ 轴，不能单独确定机身绕该轴的朝向；论文用偏航变量配合推力方向恢复姿态。

按上述数法，载荷位置 3 维、前 $N-1$ 根缆绳各 3 维、每架无人机偏航各 1 维，一共 $4N$ 维。论文式 (6) 把最后一根缆绳也显式保留，所以扩展向量是 $4N+3$ 维。三机时就是 12 维和 15 维。这多出的 3 维不是新的物理自由度：规划器可以单独调整最后一根绳，再用式 (47) 约束各绳合力符合载荷动力学。

式 (7) 把式 (6) 的向量与它从一阶到 $s-1$ 阶的时间导数放在一起，方便后面统一写约束。比如 $s=3$ 时，式 (7) 收集 $\mathbf Z,\dot{\mathbf Z},\ddot{\mathbf Z}$，并没有新增三组独立变量；后两组都由同一条轨迹求导得到。

</details>

<details class="review-details qa-item" id="qa-flatness-map"><summary><strong>式 (8) 怎么推出来？IV-A 算出的推力和姿态为什么不是实飞时照表执行？</strong></summary>

先由式 (4) 的 $\mathbf p_n=\mathbf p+l\boldsymbol\rho_n$ 求两次时间导数。绳长 $l$ 固定，所以 $\ddot{\mathbf p}_n=\ddot{\mathbf p}+l\ddot{\boldsymbol\rho}_n$。再看式 (2b)：飞行机器人受重力、螺旋桨推力和缆绳拉力，缆绳对飞机的作用朝向载荷，因而是 $-F_n\boldsymbol\rho_n$。把重力项和缆绳项移到另一侧，就得到式 (8) 的归一化推力向量：

$$
\mathbf f_n=\ddot{\mathbf p}+l\ddot{\boldsymbol\rho}_n+g\mathbf e_3+\frac{F_n}{m_n}\boldsymbol\rho_n.
$$

这里的向量单位是加速度；乘以飞机质量才是以牛顿为单位的总推力向量。接下来的公式把这个向量换成规划器要检查的几种量：

1. **式 (9)：从推力得到机身竖轴。** $\mathbf z_{\mathcal B}^n=\mathbf f_n/\|\mathbf f_n\|$。如果计算出的推力有水平分量，机身就要倾斜，否则只能提供竖直推力。注意，这一步只留下方向；需要检查最大和最小推力时，用的仍是 $\|\mathbf f_n\|$。
2. **式 (10)–(13)：由竖轴和偏航恢复姿态并算倾角。** 一个竖轴方向还不足以确定整个机身姿态，所以把对齐竖轴的四元数与偏航四元数按式 (10) 相乘。式 (13) 里的 $1-2[(q_n^x)^2+(q_n^y)^2]$ 就是机身竖轴与世界竖轴的点积；取反余弦得到倾角。只有偏航、机身保持水平时，这两个分量为零，倾角就是零。
3. **式 (14)–(16)：从姿态变化得到角速度。** 一个瞬间的姿态无法说明机身转得多快，式 (14) 因此同时用四元数 $\mathbf q_n$ 和它的时间导数 $\dot{\mathbf q}_n$。式 (15) 把结果展开为三个角速度分量。式 (16a) 中的矩阵 $\mathbf I-\mathbf f_n\mathbf f_n^{\mathsf T}/\|\mathbf f_n\|^2$ 去掉与推力平行的变化：如果推力只是增大、方向没变，机身竖轴就不需要因此转动。式 (16b) 则说明推力怎样随时间变化：对式 (8) 求导时，载荷加速度变成三阶导数，缆绳项按乘积法则分成张力变化和方向变化两项。

**这条计算链让规划器能查一条候选轨迹要求的推力、倾角和角速度是否超出能力范围。**

实际执行时，每架飞机用规划轨迹提供参考，再根据自身测到的位置、速度、姿态等修正控制指令。第 VI 节的外环与内环用 INDI 补偿实际受力和响应偏差。因此规划结果告诉飞机「期望怎么飞」，机载闭环则在当前时刻计算「该怎样纠偏」。

</details>

<details class="review-details qa-item" id="qa-net"><summary><strong>换成多机悬吊柔性绳网，还能直接使用论文的平坦性吗？</strong></summary>

论文的重构依赖固定绳长、绳子张紧以及载荷模型。对点载荷，知道载荷位置和绳方向就能计算飞机位置；利用载荷的合力方程还能恢复最后一根绳的力。柔性网有多个吊点和内部节点。当各机位置相同，网仍可能处于不同的形状或振动状态，因此原来的输出不一定能唯一恢复网的状态，不能直接沿用原论文的平坦性结论。

可以把这个问题拆成两层来理解：网的模型负责描述内部形变、各吊点运动和传递的力；单机侧仍可在已知自身所需加速度和吊点作用力的前提下，用式 (2b) 所体现的力平衡反算所需推力。两侧必须在同一个吊点上满足运动相容与作用力、反作用力关系。**能复用的是局部反算，不是整个绳网系统已经平坦的结论。**

</details>

<details class="review-details qa-item" id="qa-minco"><summary><strong>MINCO 为什么用 $2s$ 个系数？$s$ 阶导数和多项式次数是什么关系？</strong></summary>

$s$ 指平滑代价惩罚的是第 $s$ 阶导数，不是多项式次数。对单个坐标，固定一段两端从位置到 $s-1$ 阶导数的值，共有 $2s$ 个端点条件。对 $\int (p^{(s)})^2\,\mathrm dt$ 做变分，分部积分 $s$ 次后，端点变分项消失，段内得到 $p^{(2s)}=0$。因此该段最高是 **$2s-1$ 次**，共 **$2s$ 个系数**。例如，若 $s=3$，两端各给位置、速度、加速度，合计六个条件，对应五次多项式的六个系数。多段情形下，MINCO 用内部连接条件把各段联立；外层优化使用稀疏参数 $\mathbf w,\mathbf T$，而不是把每个多项式系数都当作独立变量。

</details>

<details class="review-details qa-item" id="qa-thrust"><summary><strong>推力为什么要改成惩罚函数？式 (39a)–(39d) 的每一项从哪来？</strong></summary>

**先区分三层。** 式 (37) 限制的是推力大小 $r=\|\mathbf f_n\|$；式 (38) 用越界指标衡量超出多少，再由式 (26) 的 $\mathcal L_\mu$ 把它变成非负、平滑的惩罚。式 (39a)–(39d) 求的是**内层越界指标**的梯度。如果要求最终惩罚的梯度，再乘 $\mathcal L'_\mu$。

理解上下限时，可把区间写成以 $f_{\mathrm{avg}}$ 为中心、以 $f_{\mathrm{rag}}$ 为半宽：$|r-f_{\mathrm{avg}}|\le f_{\mathrm{rag}}$。平方后，等价的越界指标是 $(r-f_{\mathrm{avg}})^2-f_{\mathrm{rag}}^2$。现有译稿式 (38) 把 $\mathcal M$ 的第二参数写作 $f_{\mathrm{rag}}$；如果按式 (33) 的 $\mathcal M(a,b)=a-b$ 直接代入，这与式 (37) 不等价。这里按式 (37) 解释阈值；阈值是常数，不改变下面对状态和系数的链式结构。举例：允许区间为 4 到 10 时，中点是 7、半宽是 3。$r=9$ 时指标为 $4-9=-5$，不惩罚；$r=11$ 时指标为 $16-9=7$，开始惩罚。

记 $\mathcal M=\mathcal M_{\mathrm{df}}^{\mathbf f_n}$，$\mathbf u=\partial\mathcal M/\partial\mathbf f_n$。在 $r>0$ 时，按平方偏移量求导，$\mathbf u=2(r-f_{\mathrm{avg}})\mathbf f_n/r$。它表示：推力向量沿任意方向变化一点，和 $\mathbf u$ 做内积，就能得到越界指标的一阶变化。以下各式都从这一行梯度 $\mathbf u^{\mathsf T}$ 出发：

1. **式 (39a)，载荷位置系数。** 第 $m$ 段里，改变 $\mathbf c_{m,\mathbf p}$ 会通过二阶基函数 $\ddot{\boldsymbol\beta}$ 改变 $\ddot{\mathbf p}$。式 (8) 中 $\partial\mathbf f_n/\partial\ddot{\mathbf p}=\mathbf I$，所以先算 $\mathbf u^{\mathsf T}(\partial\mathbf f_n/\partial\ddot{\mathbf p})$，再与 $\ddot{\boldsymbol\beta}$ 做 Kronecker 积，把三个坐标方向的梯度分摊到各个多项式系数。直观地说，载荷高度里的 $t^2$ 系数增加一点，其二阶导数会按 $2$ 倍变化；一次项则不会改变加速度。
2. **式 (39b)，绳方向角的系数。** 令 $\boldsymbol\Phi_n=(\theta_n,\phi_n)^{\mathsf T}$。式 (8) 里出现 $\boldsymbol\rho_n$ 和 $\ddot{\boldsymbol\rho}_n$，所以外层 $i\in\{0,2\}$。$i=0$ 的方向只依赖角度本身；$i=2$ 的方向二阶导数依赖角度、角速度和角加速度，所以内层 $j=0,1,2$。对每一对 $(i,j)$，依次乘「指标对推力」「推力对方向的 $i$ 阶导」「方向的 $i$ 阶导对角度的 $j$ 阶导」，最后与 $\boldsymbol\beta^{(j)}$ 做 Kronecker 积。把所有路径相加就是双重求和。
3. **式 (39c)，张力系数。** 固定其他变量，式 (8) 中 $F_n$ 只通过 $F_n\boldsymbol\rho_n/m_n$ 进入推力，所以中间导数是 $\boldsymbol\rho_n/m_n$。张力本身使用零阶基函数 $\boldsymbol\beta$，梯度就是 $[\mathbf u^{\mathsf T}(\boldsymbol\rho_n/m_n)]\boldsymbol\beta$。这里没有 $\dot F_n$，因为式 (39c) 改的是张力的系数。
4. **式 (39d)，段时间。** 固定系数，沿同一条曲线移动取值时刻。式 (39b) 里的角度链仍在，但末端换成 $\boldsymbol\Phi_n^{(j+1)}$；载荷加速度沿时间变成 $\dddot{\mathbf p}$，张力沿时间变成 $\dot F_n$。这三条路径相加，得到式 (39d) 写出的随时间变化项。若取样点是 $t_k=(k/\kappa)T_m$，还必须用式 (60b) 乘 $k/\kappa$，并对求积步长 $T_m/\kappa$ 单独求导。系数随段长变化的部分随后通过 MINCO 的映射回传。

</details>

<details class="review-details qa-item" id="qa-optimization"><summary><strong>第 V 节怎样从式 (52) 一步步变成式 (62)？每次迭代到底在更新什么？</strong></summary>

先设想一条只有两段的轨迹。起点和终点给定，优化器要决定中间连接点在哪里、两段各走多久。连接点上除了载荷位置，还记录每根绳的方向与张力、每架飞机的偏航角。它们合在一起就是 $\mathbf w$；两段时长 $T_1,T_2$ 合在一起就是 $\mathbf T$。**一轮迭代的任务是：生成这条候选轨迹，给它打分，再根据梯度调整连接点与时长。**

#### 1. 式 (52a)–(52e)：一条候选轨迹如何生成、如何打分？

式 (52b) 写作 $(\mathbf c,\mathbf T)=\mathcal L(\mathbf w,\mathbf T)$。给定连接点、段长和预设的起终点条件，MINCO 解线性方程得到所有段的系数 $\mathbf c$。第 $m$ 段在**本段时间** $t\in[0,T_m]$ 上，用 $\mathbf Z_m(t)=\mathbf c_m^{\mathsf T}\boldsymbol\beta(t)$ 求值，其中 $\boldsymbol\beta(t)=(1,t,\ldots,t^{2s-1})^{\mathsf T}$。要算速度、加速度或更高阶导数，就对基函数求导，再乘同一组系数。式 (52d)–(52e) 固定起终点处 $\mathbf Z$ 及其到 $s-1$ 阶的导数；中间连接点不等于把每段系数分开任意调整。

式 (52a) 对生成的轨迹算三笔账。积分上限用总时长 $T_\Sigma=\sum_m T_m$ 表示：

$$
\begin{aligned}
\mathcal J_E={}&\int_0^{T_\Sigma}\|\mathbf p^{(s)}(t)\|^2\,\mathrm dt\\
&+\lambda_Z\sum_{n=1}^{N}\int_0^{T_\Sigma}\|\boldsymbol\xi_n^{(s)}(t)\|^2\,\mathrm dt
+\lambda_T T_\Sigma.
\end{aligned}
$$

第一项让载荷的高阶运动变化小，第二项让缆绳角度和张力的高阶变化小，第三项避免为了平滑而无限放慢。比如取 $s=3$，第一项惩罚的是载荷加速度变化的快慢（jerk）。$s$ 是求导阶数，并非轨迹段数；$N$ 是飞机数，$m$ 是段号。

#### 2. 式 (53a)–(53c)：为什么求导后出现积分矩阵和段末值？

只取第 $m$ 段的一个载荷坐标，设系数列为 $c$，其 $s$ 阶导数是 $c^{\mathsf T}\boldsymbol\beta^{(s)}(t)$。把平方里的两个因子写开：

$$
\begin{aligned}
\int_0^{T_m}(c^{\mathsf T}\boldsymbol\beta^{(s)})^2\,\mathrm dt
&=c^{\mathsf T}Q_m c,\\
Q_m&=\int_0^{T_m}\boldsymbol\beta^{(s)}(\boldsymbol\beta^{(s)})^{\mathsf T}\,\mathrm dt.
\end{aligned}
$$

$Q_m$ 对称，所以对 $c$ 求导得到 $2Q_m c$。把这个过程用于载荷的三个坐标就是 (53a)；用于缆绳变量并乘权重 $\lambda_Z$ 就是 (53b)。对 $T_m$ 求**偏导**时，先不重新解 MINCO，把系数固定。将积分上限延长 $\Delta T$，只多出末尾的一小段面积；除以 $\Delta T$ 再取极限，就是被积函数在 $T_m$ 的值。于是 (53c) 由**段末载荷项、段末各绳项和时间项的导数 $\lambda_T$**组成。重新生成轨迹后系数也会随时间变化，那部分通过 MINCO 的链式求导另算。

#### 3. 式 (52f)–(52g)、(54)–(56)：哪些条件靠换元，哪些不能？

- **连接点上的绳变量有界。** 式 (54) 用区间中点加上 $(\xi_{\max}-\xi_{\min})\arctan\eta/\pi$，把无界变量 $\eta$ 映到开区间。比如区间 $(2,6)$ 的中点是 4，$\eta=1$ 时经 $\arctan(1)=\pi/4$ 得到 5；$\eta$ 增大，也只会逐渐接近 6。因为 $\mathrm d(\arctan\eta)/\mathrm d\eta=1/(1+\eta^2)$，上游梯度乘 $(\xi_{\max}-\xi_{\min})/[\pi(1+\eta^2)]$ 就得到式 (55)。这只保证被换元的内部连接点，不能据此保证段内插值也不越界。
- **段时长必须大于零。** 式 (56) 用 $T_m=e^{\tau_m}$，任何有限实数 $\tau_m$ 都对应正时长。时长梯度回到 $\tau_m$ 时要乘 $\mathrm dT_m/\mathrm d\tau_m=T_m$。
- **整段上的避障、推力等限制。** 式 (52f) 要求对每个时刻都有 $\mathcal G(\mathbf Z^{[s-1]}(t))\preceq\mathbf0$，其中 $\preceq$ 表示每个约束分量都不大于零。仅知道连接点合法，无从判断两点之间是否贴近障碍。
- **载荷合力方程。** 式 (52g) 要求残差 $\ddot{\mathbf p}+g\mathbf e_3-\sum_n F_n\boldsymbol\rho_n/m_L$ 为零。因为式 (6) 把所有绳的力都保留为待规划量，所以即使每根绳各自在允许范围内，它们的合力也未必与载荷加速度匹配。这个残差要单独检查，并在后面的代价里处理。

#### 4. 式 (57)–(59)：为什么把逐时刻限制改成积分？梯形求积怎么算？

例如，障碍约束用「要求的净距减去实际净距」作越界指标。指标为负或零时，$\mathcal L_\mu$ 返回零；为正时就给出正惩罚。把各项非负惩罚加成 $\mathcal J_{\mathcal G}(t)$ 后，要求其积分不大于零（式 57），实际上是要求积分为零。若惩罚连续，任何时刻出现正值，附近就会有一段正面积。这个推理针对**精确积分**，并不意味着只查几个采样点就足够。

式 (58) 按段累加。对第 $m$ 段，式 (59) 取 $t_k=(k/\kappa)T_m$，用两端半权重的梯形公式。记 $g_k=\mathcal J_{\mathcal G}(\mathbf Z_m^{[s-1]}(t_k))$，则

$$
\mathcal J_{\mathcal G,m}^{\Sigma}=\frac{T_m}{\kappa}\left(\frac{g_0}{2}+g_1+\cdots+g_{\kappa-1}+\frac{g_\kappa}{2}\right).
$$

比如段长 2 秒、分两等份，在 0、1、2 秒算得惩罚 $0,3,1$，两个梯形的面积分别是 $(0+3)/2$ 和 $(3+1)/2$，合计 3.5。动力学等式也按段对**非负残差代价**做近似；不能直接把有正有负的残差相加，否则误差可能抵消。

#### 5. 式 (60a)–(60b)：段时长梯度为什么有两项？

固定段长再改系数，采样时刻和权重都不变，所以式 (60a) 就是对每个 $g_k$ 求系数梯度，再按原权重求和。固定系数再改段长时，式 (59) 的**前面系数**和**求和内部**都会变。把两次求导写开：

$$
\begin{aligned}
\frac{\partial\mathcal J_{\mathcal G,m}^{\Sigma}}{\partial T_m}
&=\frac{1}{\kappa}\sum_k\bar\omega_k g_k
+\frac{T_m}{\kappa}\sum_k\bar\omega_k\frac{\partial g_k}{\partial t_k}\frac{k}{\kappa}\\
&=\frac{\mathcal J_{\mathcal G,m}^{\Sigma}}{T_m}
+\frac{T_m}{\kappa^2}\sum_k k\bar\omega_k\frac{\partial g_k}{\partial t_k}.
\end{aligned}
$$

第一项来自梯形变宽：$T_m/\kappa$ 的导数是 $1/\kappa$。第二项来自取值时刻移动：$t_k$ 的导数是 $k/\kappa$，所以第零个时刻不动，段末时刻跟段长一比一移动。举例，只为检验公式，取一条已固定的曲线，其沿时间的惩罚恰好是 $g(t)=t$。梯形公式对线性函数精确，结果是 $T_m^2/2$，所以当 $T_m=2,\kappa=2$ 时，正确梯度是 2。式 (60b) 的第一项算出 1，第二项也算出 1。漏掉任何一项都会只得到一半。

#### 6. 式 (61)–(62)：求解器实际改的是什么？

式 (61a) 按权重加总环境避障、机间避碰，以及速度、推力、倾角、角速度的越界惩罚；式 (61b) 单列载荷耦合动力学惩罚。将两类惩罚按式 (59) 累计，再加到式 (52a) 的原始目标上，就是式 (62)：

$$
\min_{\boldsymbol\varpi,\boldsymbol\tau}\;\mathcal J_E+\sum_{m=1}^{M}\left(\mathcal J_{\mathcal G,m}^{\Sigma}+\mathcal J_{\mathcal H,m}^{\Sigma}\right).
$$

$\boldsymbol\varpi$ 装的是内部连接点上的载荷位置、各绳的无界表示 $\boldsymbol\eta_n$ 和各机偏航角。$\boldsymbol\tau$ 装的是段时长的无界表示。一次迭代可按下面的顺序读：

1. **生成候选轨迹。** 将 $\boldsymbol\varpi,\boldsymbol\tau$ 换算成 $\mathbf w,\mathbf T$，由 MINCO 解出 $\mathbf c$。
2. **算总分。** 用系数算各采样时刻的状态和控制需求，再累计代价。由式 (53)、(60) 等式得到对系数的梯度，以及固定系数时对段时长的偏导。
3. **把梯度传回去。** 例如，移动一个连接点会改变多项式系数，所以总分对 $\mathbf w$ 的梯度来自系数梯度乘上系数对连接点的导数。对 $\mathbf T$ 则要把这个间接贡献与第 2 步的直接偏导相加。论文复用求系数时的带状矩阵分解来做这一步。随后对有界绳分量乘式 (55) 的换元导数，对段时长乘 $T_m$，就能更新 $\boldsymbol\varpi,\boldsymbol\tau$。

式 (62) 中的「无约束」指外层求解器可以在实数空间直接更新这些辅助变量。连接点范围和时长正值由换元保证；碰撞间距、推力和载荷动力学通过有限采样的罚项近似处理，不能从目标值下降直接推出整条连续轨迹严格满足式 (52f)–(52g)。

</details>

<h2 id="references">参考文献</h2>

[1] K. Sreenath, T. Lee, and V. Kumar, “Geometric control and differential flatness of a quadrotor uav with a cable-suspended load,”（缆绳悬吊载荷四旋翼无人机的几何控制与微分平坦性） in 52nd IEEE conference on decision and control. IEEE, 2013, pp. 2269–2274.

[2] P. Foehn, D. Falanga, N. Kuppuswamy, R. Tedrake, and D. Scaramuzza, “Fast trajectory optimization for agile quadrotor maneuvers with a cable-suspended payload,”（面向缆绳悬吊载荷四旋翼敏捷机动的快速轨迹优化） July 2017.

[3] S. Tang, V. Wüest, and V. Kumar, “Aggressive flight with suspended payloads using vision-based control,”（基于视觉控制的悬吊载荷高机动飞行） IEEE Robotics and Automation Letters, vol. 3, no. 2, pp. 1152–1159, 2018.

[4] C. Y. Son, H. Seo, D. Jang, and H. J. Kim, “Real-time optimal trajectory generation and control of a multi-rotor with a suspended load for obstacle avoidance,”（悬吊载荷多旋翼飞行器的实时最优避障轨迹生成与控制） IEEE Robotics and Automation Letters, vol. 5, no. 2, pp. 1915–1922, 2020.

[5] J. Zeng, P. Kotaru, M. W. Mueller, and K. Sreenath, “Differential flatness based path planning with direct collocation on hybrid modes for a quadrotor with a cable-suspended payload,”（基于微分平坦性的缆绳悬吊载荷四旋翼路径规划：混合模式上的直接配点法） IEEE Robotics and Automation Letters, vol. 5, no. 2, pp. 3074–3081, 2020.

[6] S. Belkhale, R. Li, G. Kahn, R. McAllister, R. Calandra, and S. Levine, “Model-based meta-reinforcement learning for flight with suspended payloads,”（面向悬吊载荷飞行的基于模型的元强化学习） IEEE Robotics and Automation Letters, vol. 6, no. 2, pp. 1471–1478, 2021.

[7] G. Yu, D. Cabecinhas, R. Cunha, and C. Silvestre, “Aggressive maneuvers for a quadrotor-slung-load system through fast trajectory generation and tracking,”（通过快速轨迹生成与跟踪实现四旋翼吊载系统的高机动飞行） Autonomous Robots, vol. 46, no. 4, pp. 499–513, 2022.

[8] H. Li, H. Wang, C. Feng, F. Gao, B. Zhou, and S. Shen, “Autotrans: A complete planning and control framework for autonomous uav payload transportation,”（AutoTrans：自主无人机载荷运输的完整规划与控制框架） IEEE Robotics and Automation Letters, vol. 8, no. 10, pp. 6859–6866, 2023.

[9] H. Wang, H. Li, B. Zhou, F. Gao, and S. Shen, “Impact-aware planning and control for aerial robots with suspended payloads,”（考虑冲击的悬吊载荷飞行机器人规划与控制） IEEE Transactions on Robotics, vol. 40, pp. 2478–2497, 2024.

[10] D. Mellinger, M. Shomin, N. Michael, and V. Kumar, “Cooperative grasping and transport using multiple quadrotors,”（利用多台四旋翼飞行器实现协同抓取与运输） in Distributed Autonomous Robotic Systems: The 10th International Symposium. Springer, 2013, pp. 545–558.

[11] G. Loianno and V. Kumar, “Cooperative transportation using small quadrotors using monocular vision and inertial sensing,”（基于单目视觉和惯性传感的小型四旋翼协同运输） IEEE Robotics and Automation Letters, vol. 3, no. 2, pp. 680–687, 2017.

[12] Z. Wang, S. Singh, M. Pavone, and M. Schwager, “Cooperative object transport in 3d with multiple quadrotors using no peer communication,”（无需机间通信的多四旋翼三维物体协同运输） in 2018 IEEE International Conference on Robotics and Automation (ICRA). IEEE, 2018, pp. 1064–1071.

[13] M. Bernard, K. Kondak, I. Maza, and A. Ollero, “Autonomous transportation and deployment with aerial robots for search and rescue missions,”（面向搜救任务的飞行机器人自主运输与部署） Journal of Field Robotics, vol. 28, no. 6, pp. 914–931, 2011.

[14] C. Masone, H. H. Bülthoff, and P. Stegagno, “Cooperative transportation of a payload using quadrotors: A reconfigurable cable-driven parallel robot,”（基于四旋翼飞行器的载荷协同运输：一种可重构缆绳驱动并联机器人） in 2016 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2016, pp. 1623–1630.

[15] P. Prajapati, S. Parekh, and V. Vashista, “On the human control of a multiple quadcopters with a cable-suspended payload system,”（多四旋翼缆绳悬吊载荷系统的人工控制） in 2020 IEEE international conference on robotics and automation (ICRA). IEEE, 2020, pp. 2253–2258.

[16] G. Li, X. Liu, and G. Loianno, “Rotortm: A flexible simulator for aerial transportation and manipulation,”（RotorTM：面向空中运输与操控的灵活仿真器） IEEE Transactions on Robotics, vol. 40, pp. 831–850, 2024.

[17] E. Kaufmann, L. Bauersfeld, A. Loquercio, M. Müller, V. Koltun, and D. Scaramuzza, “Champion-level drone racing using deep reinforcement learning,”（基于深度强化学习的冠军级无人机竞速） Nature, vol. 620, no. 7976, pp. 982–987, 2023.

[18] N. Michael, J. Fink, and V. Kumar, “Cooperative manipulation and transportation with aerial robots,”（利用飞行机器人实现协同操控与运输） Autonomous Robots, vol. 30, pp. 73–86, 2011.

[19] J. Fink, N. Michael, S. Kim, and V. Kumar, “Planning and control for cooperative manipulation and transportation with aerial robots,”（飞行机器人协同操控与运输的规划和控制） The International Journal of Robotics Research, vol. 30, no. 3, pp. 324–334, 2011.

[20] Q. Jiang and V. Kumar, “The inverse kinematics of cooperative transport with multiple aerial robots,”（多飞行机器人协同运输的逆运动学） IEEE Transactions on Robotics, vol. 29, no. 1, pp. 136–145, 2012.

[21] M. Manubens, D. Devaurs, L. Ros, and J. Cortés, “Motion planning for 6-d manipulation with aerial towed-cable systems,”（空中拖缆系统六维操控的运动规划） in Proceedings of Robotics: Science and Systems, Berlin, Germany, June 2013, p. 8p.

[22] K. Sreenath and V. Kumar, “Dynamics, control and planning for cooperative manipulation of payloads suspended by cables from multiple quadrotor robots,”（多台四旋翼机器人通过缆绳悬吊载荷进行协同操控的动力学、控制与规划） June 2013.

[23] D. Mellinger and V. Kumar, “Minimum snap trajectory generation and control for quadrotors,”（四旋翼飞行器的最小 snap 轨迹生成与控制） in 2011 IEEE international conference on robotics and automation. IEEE, 2011, pp. 2520–2525.

[24] B. E. Jackson, T. A. Howell, K. Shah, M. Schwager, and Z. Manchester, “Scalable cooperative transport of cable-suspended loads with uavs using distributed trajectory optimization,”（利用分布式轨迹优化实现可扩展的多无人机缆绳吊载协同运输） IEEE Robotics and Automation Letters, vol. 5, no. 2, pp. 3368–3374, 2020.

[25] S. Sun and A. Franchi, “Nonlinear mpc for full-pose manipulation of a cable-suspended load using multiple uavs,”（基于非线性模型预测控制的多无人机悬吊载荷全位姿操控） in 2023 International Conference on Unmanned Aircraft Systems (ICUAS). IEEE, 2023, pp. 969–975.

[26] K. Wahba, J. Ortiz-Haro, M. Toussaint, and W. Hönig, “Kinodynamic motion planning for a team of multirotors transporting a cable-suspended payload in cluttered environments,”（杂乱环境中多旋翼编队运输缆绳悬吊载荷的运动学与动力学规划） arXiv preprint arXiv:2310.03394, 2023.

[27] T. Lee, K. Sreenath, and V. Kumar, “Geometric control of cooperating multiple quadrotor uavs with a suspended payload,”（悬吊载荷多四旋翼无人机的协同几何控制） in 52nd IEEE conference on decision and control. IEEE, 2013, pp. 5510–5515.

[28] T. Lee, “Geometric control of quadrotor uavs transporting a cable-suspended rigid body,”（运输缆绳悬吊刚体的四旋翼无人机几何控制） IEEE Transactions on Control Systems Technology, vol. 26, no. 1, pp. 255–264, 2017.

[29] G. Li, R. Ge, and G. Loianno, “Cooperative transportation of cable suspended payloads with mavs using monocular vision and inertial sensing,”（基于单目视觉与惯性传感的微型飞行器缆绳吊载协同运输） IEEE Robotics and Automation Letters, vol. 6, no. 3, pp. 5316–5323, 2021.

[30] J. Geng and J. W. Langelaan, “Cooperative transport of a slung load using load-leading control,”（基于载荷先导控制的吊载协同运输） Journal of Guidance, Control, and Dynamics, vol. 43, no. 7, pp. 1313–1331, 2020.

[31] G. Li and G. Loianno, “Nonlinear model predictive control for cooperative transportation and manipulation of cable suspended payloads with multiple quadrotors,”（多四旋翼缆绳悬吊载荷协同运输与操控的非线性模型预测控制） in 2023 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS). IEEE, 2023, pp. 5034–5041.

[32] K. Wahba and W. Hönig, “Efficient optimization-based cable force allocation for geometric control of a multirotor team transporting a payload,”（面向多旋翼编队载荷运输几何控制的高效优化缆绳力分配） IEEE Robotics and Automation Letters, vol. 9, no. 4, pp. 3688–3695, 2024.

[33] K. Klausen, C. Meissen, T. I. Fossen, M. Arcak, and T. A. Johansen, “Cooperative control for multirotors transporting an unknown suspended load under environmental disturbances,”（环境扰动下多旋翼飞行器运输未知悬吊载荷的协同控制） IEEE Transactions on Control Systems Technology, vol. 28, no. 2, pp. 653–660, 2018.

[34] H. G. De Marina and E. Smeur, “Flexible collaborative transportation by a team of rotorcraft,”（旋翼飞行器编队的灵活协同运输） in 2019 International Conference on Robotics and Automation (ICRA). IEEE, 2019, pp. 1074–1080.

[35] M. Gassner, T. Cieslewski, and D. Scaramuzza, “Dynamic collaboration without communication: Vision-based cable-suspended load transport with two quadrotors,”（无通信动态协同：基于视觉的双四旋翼缆绳吊载运输） in 2017 IEEE International Conference on Robotics and Automation (ICRA). IEEE, 2017, pp. 5196–5202.

[36] M. Tognon, C. Gabellieri, L. Pallottino, and A. Franchi, “Aerial co-manipulation with cables: The role of internal force for equilibria, stability, and passivity,”（基于缆绳的空中协同操控：内力对平衡、稳定性和无源性的作用） IEEE Robotics and Automation Letters, vol. 3, no. 3, pp. 2577–2583, 2018.

[37] A. Tagliabue, M. Kamel, R. Siegwart, and J. Nieto, “Robust collaborative object transportation using multiple mavs,”（基于多台微型飞行器的鲁棒物体协同运输） The International Journal of Robotics Research, vol. 38, no. 9, pp. 1020–1044, 2019.

[38] W. Xu, Y. Cai, D. He, J. Lin, and F. Zhang, “Fast-lio2: Fast direct lidar–inertial odometry,”（FAST-LIO2：快速直接激光雷达–惯性里程计） IEEE Transactions on Robotics, vol. 38, no. 4, pp. 2053–2073, 2022.

[39] E. Tal and S. Karaman, “Accurate tracking of aggressive quadrotor trajectories using incremental nonlinear dynamic inversion and differential flatness,”（基于增量非线性动态逆与微分平坦性的四旋翼高机动轨迹精确跟踪） IEEE Transactions on Control Systems Technology, vol. 29, no. 3, pp. 1203–1218, 2021.

[40] M. Watterson and V. Kumar, “Control of quadrotors using the hopf fibration on so (3),”（利用 SO(3) 上的 Hopf 纤维化控制四旋翼飞行器） in Robotics Research: The 18th International Symposium ISRR. Springer, 2019, pp. 199–215.

[41] Z. Wang, X. Zhou, C. Xu, and F. Gao, “Geometrically constrained trajectory optimization for multicopters,”（多旋翼飞行器的几何约束轨迹优化） IEEE Transactions on Robotics, vol. 38, no. 5, pp. 3259–3278, 2022.

[42] L. S. Jennings and K. L. Teo, “A computational algorithm for functional inequality constrained optimization problems,”（函数不等式约束优化问题的计算算法） Automatica, vol. 26, no. 2, pp. 371–375, 1990.

[43] W. H. Press, S. A. Teukolsky, W. T. Vetterling, and B. P. Flannery, *Numerical Recipes 3rd Edition: The Art of Scientific Computing*（数值计算方法（第 3 版）：科学计算的艺术）， 3rd ed. USA: Cambridge University Press, 2007.

[44] J. Pan, S. Chitta, and D. Manocha, “Fcl: A general purpose library for collision and proximity queries,”（FCL：用于碰撞与邻近查询的通用库） in 2012 IEEE International Conference on Robotics and Automation. IEEE, 2012, pp. 3859–3866.

[45] J. Ortiz-Haro, W. Hönig, V. N. Hartmann, and M. Toussaint, “idb-A*: Iterative search and optimization for optimal kinodynamic motion planning,”（idb-A*：面向最优运动学与动力学规划的迭代搜索与优化） IEEE Transactions on Robotics, pp. 1–19, 2024.

[46] C. Mastalli, R. Budhiraja, W. Merkt, G. Saurel, B. Hammoud, M. Naveau, J. Carpentier, L. Righetti, S. Vijayakumar, and N. Mansard, “Crocoddyl: An efficient and versatile framework for multi-contact optimal control,”（Crocoddyl：高效通用的多接触最优控制框架） in 2020 IEEE International Conference on Robotics and Automation (ICRA). IEEE, 2020, pp. 2536–2542.
