# 基于感觉运动策略的精确高动态飞行机动

<div class="review-route"><strong>复读入口</strong><ol><li><a href="#abstract">摘要</a>与<a href="#intro">引言</a>：先抓住问题设定——只有机载视觉和本体感知，如何在 SE(3) 约束下以极小净空穿过开口。</li><li><a href="#results">结果</a>：按小净空矩形开口 → 动态开口 → 连续开口 → 不同几何形状的顺序读，注意每组实验用的是实机、硬件在环还是仿真。</li><li>策略学习的关键要素：<a href="#results">有引导的重置</a>与仿真到现实随机化，直接对应<a href="#methods">材料与方法</a>中的训练细节。</li><li>需要核对基线对比时看<a href="#results">与参考基线系统的性能比较</a>；完整公式、奖励与随机化参数在<a href="#methods">材料与方法</a>；文献编号见<a href="#references">参考文献</a>。</li></ol></div>

*Science Robotics* 11(115), eaeb0180（2026）。Tianyue Wu、Guangtong Xu、Zihan Wang、Junxiao Lin、Tianyang Chen、Yuze Wu、Zhichao Han、Zhiyang Liu、Fei Gao。浙江大学控制科学与工程学院信息物理系统与控制研究所、浙江大学湖州研究院、Differential Robotics Technology。中文译文依据 2026 年 6 月 17 日勘误版；图内标注保留英文。

<h2 id="abstract">摘要</h2>

仅凭轻量化机载传感器实现精确的高动态机动，仍是充分发挥无人机机动性的一个关键瓶颈。此类机动能让飞行器穿过环境中的狭窄开口，从而扩大可达范围。一个典型问题是：四旋翼飞行器如何在三维特殊欧氏群 $SE(3)$ 的约束下，以高动态机动穿过狭窄开口？这要求飞行器利用瞬时倾斜姿态和机体外形的不对称性通过开口。为实现这类机动，我们开发了感觉运动策略，将机载视觉和本体感知直接映射为底层控制指令。策略在仿真中通过强化学习（RL）和端到端策略蒸馏训练得到。我们用基于模型的规划器生成轨迹，并以此设计初始化策略，缓解了无模型强化学习难以在受限解空间中探索的问题。通过精心设计仿真到现实的迁移过程，策略能够控制四旋翼以很小的净空穿过狭窄开口，且具有很高的重复性。例如，在事先不知道开口位置或朝向的情况下，该方法使四旋翼能够以 5 厘米净空穿过倾斜角最高达 90° 的矩形开口。策略虽未在动态开口上训练，却能以反应式伺服控制引导四旋翼穿过移动开口。我们在由多个彼此靠近的狭窄开口构成的高难度赛道上验证了该方法。此外，无需手动定义穿越位姿或视觉特征，即可针对不同几何形状的开口训练策略，体现了该策略学习方法的灵活性。

<h2 id="intro">引言</h2>

四旋翼是世界上机动性最强的机器人系统之一，已展现出通过高动态机动高效完成任务的出色能力（1–6）。要在受限环境中安全部署飞行器，必须精确执行这些机动；这又高度依赖于能否为序贯决策提取准确的反馈。外部定位基础设施可为决策提供可靠、直接的系统状态信息；相比之下，仅依靠机载传感数据的四旋翼则很难获取在准确性和可靠性上与之相当的状态反馈。

尽管存在这些困难，自然界已实现了精准的感觉运动能力。如图 1A 所示，鸟类仅凭自身的感知系统，就能熟练地以高动态机动穿过与其身体尺寸相当的狭窄空间（7–9）。这种能力使它们得以充分利用复杂环境中的空间资源，在空间结构复杂的栖息地中取得生存优势（10、11）。同样，要充分发挥自主四旋翼的机动性并尽可能扩大任务可达空间，即便净空很小，也希望它们能够自如地穿过建筑物的窗户、树木间的缝隙或洞穴入口等受限开口。最能体现此类能力的演示之一，是飞行器通过高动态全身机动，适时让机体横滚或俯仰，快速穿过在接近悬停的状态下根本无法通过的狭窄开口（1、12）。

这类问题可抽象为经典的窄口穿越问题（1、12–14）：在平移与转动动力学紧密耦合的情况下，自主四旋翼必须准确确定通过狭窄可通行空间的位姿和时机。然而，以往大多数研究假定问题完全可观测，依靠外部定位系统精确地实时跟踪四旋翼状态，从而实现穿越（1、12、15、16）。过去十年间，随着计算机视觉和传感器融合技术的发展（17、18），少数研究（13、14）使用视觉惯性里程计（18）估计状态，无需外部定位设备便实现了窄口穿越。然而，文献（13）的方法依赖部署前预先规划的穿越轨迹，无法实时感知开口，也不会根据感知不确定性（19）和跟踪偏差动态重规划。为弥补这一点，文献（14）的研究人员为矩形开口设计了基于规则的两阶段轨迹规划器和手工视觉特征，实现了实时重规划和开口位姿检测，并在 8 厘米净空下成功穿过倾斜角最高 45° 的开口。但这些演示依赖于对特定实验设置过度适配的算法设计：推广到其他精确高动态机动任务（如连续穿越多个开口，或穿越几何形状各异的开口）时，这套方法既不方便，效果也不理想。此外，上述方法依赖人为划分的模块，如状态估计和轨迹优化（20、21）。各模块独立调参与优化（13、14、21），模块之间手动定义的接口不可避免地引入信息损失和级联误差（20、22、23）。精度要求不高的应用可以容忍此类误差，但在容错余地很小的窄口中进行高动态飞行时，这些误差可能造成严重后果。

这引出了一个根本性的设计问题：要精确地以高动态机动穿过狭窄开口，是否一定要沿用模块之间设有人工接口的架构？生物系统中从感知到行动的直接闭环提示了另一种思路：鸟类能够自如地以高动态机动穿过狭窄开口，并不显式依赖开口位姿估计、里程计积分或轨迹规划。如图 1A 所示，鸟类的具身系统凭经验形成记忆，在反应式控制中将视觉和前庭输入直接转化为运动指令，实现了当前工程技术尚无法企及的感觉运动机动能力。受此启发，我们研究了一种计算方法，试图以数据直接学习感知到行动的映射，不显式传递误差，也不依赖静态的中间表征。相关思路被称为感觉运动学习或视觉运动学习（23），已在物体操作（23）、基于感知的足式运动（24）和高速无人机竞速（25）等机器人领域展现出潜力。然而，这些应用要么处于准静态条件（23），要么受益于高自由度驱动而能从误差中恢复（24），要么具有容错余地相对较大的解空间（25）。

其中，文献（25）与我们的工作最为相关。与之类似，我们以二值化地标观测替代原始单目图像，以便用轻量化的感知方案实现仿真到现实的迁移，并采用端到端的设计思路实现四旋翼自主导航。不过，本研究面临一项独特挑战：穿越狭窄开口要求四旋翼利用机体外形的不对称性和瞬时倾斜位姿；因此，在三维特殊欧氏群 $SE(3)$ 中，飞行器的碰撞几何体与环境之间存在严格的非凸约束（12）。这不同于无人机竞速场景：后者追求时间最优，但只考虑相对宽松的位置约束（25）。问题仍在于：当控制容差有限时，感觉运动策略学习方法能否在严格约束下完成穿越窄口所需的高动态机动？

<figure class="paper-figure"><img src="files/figures/original-1.webp" alt="Figure 1" loading="lazy"></figure>

**图 1．工作原理和系统实现。**（A）一只苍鹰以精确的高动态机动穿过落叶乔木之间的空隙。它完全依靠自身的感知系统来引导这一行为。鸟的小脑整合来自眼睛的视觉输入和来自前庭系统的本体感知信号，生成精确的运动指令，帮助它穿过开口。（B）搭载感觉运动策略的四旋翼平台示意图。该平台仅用机载感知即可实现精确的高动态飞行。策略融合视觉感知和本体感知，直接生成底层控制指令，无需以状态估计或参考轨迹等作为显式中间接口。（C）所提方法在四旋翼系统上展现的主要能力：（i）单开口穿越；（ii）动态开口穿越；（iii）连续开口穿越；（iv）穿越不同几何形状的开口。

图源：（A）Nature Picture Library／Alamy。

本文提出一套感觉运动策略学习框架，将强化学习（RL）（26、27）与策略蒸馏（28）相结合，通过仿真到现实的迁移实现精确的高动态机动。该方法在系统层面端到端地传播梯度，从而优化整个控制流程（23）。我们不使用人工设计的特征提取流程，而是让方法通过经验学习自主形成与任务相关的表征（29、30）。所得策略将高维视觉信号和惯性数据直接映射为底层控制指令（总推力和机体系角速度），类似于鸟类飞行中感知与运动的紧密结合。不过，直接利用高维时序观测学习策略并不容易：观测空间复杂、可行解空间狭窄，导致强化学习的探索效率很低。为应对观测复杂性，我们采用解耦方法（31），将原问题分成两个阶段：首先，用强化学习为可获取特权信息的马尔可夫决策过程（MDP）寻找鲁棒解；然后，通过在线模仿学习（32）进行策略蒸馏（28），建立从历史像素观测到动作的映射。即使使用低维的特权观测空间，探索可行解对通用的无模型强化学习算法依然困难，因为狭窄的可行解空间严重制约了学习效率。为此，我们在仿真中采用基于模型的轨迹优化（12），利用可微的微分平坦动力学（33）生成开环轨迹，并从这些轨迹上选取状态来初始化智能体，以有效引导探索。由于复杂的气动效应（34、35）以及电压波动等因素引起的执行机构噪声（20），很难完美仿真四旋翼的动力学。特别是，实飞经历的状态分布可能偏离仿真训练中的分布，飞行器因此可能进入训练不充分的状态；在控制余量很小的情况下，这就可能导致失败。此外，部署后的策略不能直接获取位置和速度反馈，也不知道穿越位姿，因此必须从高维的外部感知数据中形成与任务有关的（潜在）表征，学会推断决策所需的线索。该表征完全在仿真中学得，必须足够鲁棒，才能在运行过程中抵御从仿真到现实的分布偏移。为此，我们在训练中采用多种随机化手段，扩大策略得到充分训练的状态范围，并学习能稳健提取决策线索的表征。这是实机部署成功的关键。

通过上述感觉运动学习方法，所得策略仅凭机载视觉和本体感知，就实现了多种穿越狭窄开口的精确高动态机动（见视频 1）。例如，四旋翼在事先不知道矩形开口具体位置和姿态的情况下，能够以很高的重复性穿过倾斜角最高达 90° 的开口（图 1C-i）。值得注意的是，尽管没有在动态开口上训练，策略仍能通过伺服控制使四旋翼成功穿过运动模式不可预测的开口（图 1C-ii），展现了策略的反应式控制能力。通过在含多个开口的赛道上训练策略，系统还能够连续穿越彼此紧邻的开口，以极具挑战性的方式验证了感觉运动策略执行精确高动态飞行的能力（图 1C-iii）。我们还表明，该方法能训练出使四旋翼在现实环境中穿过各种几何形状的狭窄区域的策略（图 1C-iv），这些策略无需手动定义穿越状态或设计视觉特征。总之，本工作的主要贡献在于，通过端到端策略在严格的 $SE(3)$ 约束下实现精确的感觉运动高动态机动，并证明所得系统在这一经典机器人基准任务上达到了先进水平。该策略学习框架将现有的策略蒸馏框架与针对狭窄解空间改进的强化学习过程结合起来；通过系统设计仿真到现实的迁移环节并开展实机消融实验，所得策略在现实环境的多种窄口穿越任务中实现了很高的重复性。

**视频 1．感觉运动策略使仅依靠机载感知的四旋翼实现精确的高动态机动。** 通过端到端的感觉运动映射，仅依靠机载感知的四旋翼便能执行多种全身机动，以很小的净空穿过狭窄开口。金色尾迹是对飞行轨迹的艺术化呈现。

<h2 id="results">结果</h2>

### 实验设置

我们主要考察四旋翼能否在净空很小的情况下，以精确的高动态机动穿过狭窄的可通行区域。本文通常将此类区域称为开口，并通过视觉地标识别，如图 1C 所示。先前的方法将任务表述为目标状态跟踪（1、13）；与之不同，本研究由策略自主确定穿越状态（12）。这对非矩形开口的穿越尤为重要，因为这类开口的最优穿越状态无法直观地预先设定。

为验证所提方法，我们研制了图 1B 所示的四旋翼平台。按螺旋桨最外侧桨尖之间的距离测量，其尺寸为 38 厘米 × 10 厘米。四旋翼搭载一台视场（FoV）为 82° × 72° 的单目相机和机载 PX4 Autopilot 飞行控制器（36）。所有计算均在集成于该平台的 NVIDIA Jetson Orin NX（37）上完成。相机以 1280 × 1024 像素的分辨率采集开口图像，随后下采样至 320 × 256 像素，作为神经网络策略的输入。飞控执行策略生成的推力和机体系角速度指令，同时实时提供四旋翼横滚和俯仰姿态分量的测量值。在策略接管前，飞控融合光流模块的数据以保持悬停。四旋翼完全穿过开口后，策略自动启动恢复程序，这套基于光流的控制系统也负责稳定飞行器，详见“实机部署”一节。所有实验均将单位质量净推力设为重力加速度的 0.61 倍（即 $6\ \mathrm{m/s^2}$）至 2.04 倍（即 $20\ \mathrm{m/s^2}$），最大角速度则限制为 $6\ \mathrm{rad/s}$。

为避免硬件频繁受损，部分实验在硬件在环（HIL）测试平台上进行。我们在该平台上部署神经网络策略来控制实体四旋翼，但不在环境中布置实体开口，而是将动作捕捉系统的数据与飞控内置的惯性测量单元（IMU）数据融合，得到状态信息，据此生成合成图像输入，以替代对地标的直接观测。我们根据记录的状态估计数据判断四旋翼是否无碰撞地穿过狭窄的可通行区域。

利用这些实验平台，我们在多种不同设置下进行了全面实验，其中包括 100 多次自主穿越实体开口的实机试验。实验展示了该方法带来的几项关键能力：以很高的成功率执行矩形开口的高动态穿越；未在动态开口场景中专门训练也能穿过动态开口；连续穿越彼此紧邻的开口；以及穿越各种几何形状的开口。

### 小净空矩形开口穿越

首先，我们在可通行区域为 20 厘米 × 60 厘米的矩形开口上评估了所提方法。四旋翼位于开口中央时，考虑到机体高度为 10 厘米，沿开口短边方向的单侧净空仅为 5 厘米。该设置与文献（12）类似，但文献（12）使用动作捕捉系统精确跟踪四旋翼状态。以下部分试验的录像见补充视频 S1。

图 2A 展示了从不同初始位置出发穿过同一开口的轨迹。开口倾斜 60°，但这一姿态在部署前未知。图 2B 展示了穿过不同未知横滚角开口的运行轨迹。在实验中，当开口横滚角为 60° 或更小时，策略的表现近乎完美，30 次试验中成功 29 次。横滚角超过 60° 时，成功率略有下降，为 90%（30 次试验中成功 27 次）。运行轨迹表明，虽然我们没有显式施加穿越位姿约束，系统仍能在通过开口平面的瞬间自主将机体纵轴调整至与矩形开口边缘平行，且不需要显式检测开口位姿。图 2C 给出了穿越倾斜 90° 开口时的控制输入。此时，策略将机体系 $x$ 轴角速度指令推至预设上限 $6\ \mathrm{rad/s}$，使四旋翼在穿越时的横滚角接近 90°。

当开口的俯仰角设为 30° 时，部署成功率为 100%；俯仰角为 45° 时降至 80%，60° 时降至 73.3%，每种设置均进行了 15 次试验。图 2C 中标为“Pitch 45°”的控制指令曲线表明，策略学会了先增大俯仰角以推动飞行器前进，再细致地调整俯仰角和推力，使飞行器在安全穿过开口前沿水平方向减速。有限的垂直视场有时会使开口完全脱离感知范围（图 2C 中的“不可见时段”），但四旋翼仍能在多数试验中成功穿过开口。这归功于循环神经网络输出的、用于处理历史感知数据的信念状态（38）；该网络见“通过交互式模仿学习进行观测空间蒸馏”一节。

<figure class="paper-figure"><img src="files/figures/original-2.webp" alt="Figure 2" loading="lazy"></figure>

**图 2．小净空矩形开口穿越。**（A）四旋翼从分布范围较广的初始位置出发，自主穿过倾斜姿态未知但保持不变的开口；倾斜角真值为 60°。（B）自主穿过不同朝向开口的运行轨迹。（C）B 中两次试验（开口横滚 90° 和开口俯仰 45°）的策略控制指令及实测响应。图中，“Ref”表示参考控制指令（策略输出），“Resp”表示相应量的实测响应。穿越时段按图例标出，定义为飞行器从首次进入开口平面到完全离开该平面的时段，通过分析试验录像确定。若穿越前曾出现整个地标都脱离视场的情况，图中也标出了这段“不可见时段”。

### 反应式动态开口穿越

我们还开展了动态开口穿越实验。结果表明，尽管策略并未在地标移动的场景中训练，仍能控制四旋翼穿过运动情况未知的开口。具体来说，实验人员在四旋翼飞行时手持开口框架，使其平移或转动，如图 3A 所示，更多试验见补充视频 S2。图 3A-i 的实验中，窄口起初保持静止，待四旋翼飞过一段距离后，实验人员刻意转动框架。面对这一转动扰动，四旋翼仍能成功调整飞行轨迹，并保持精确的穿越位姿。图 3A-ii 的实验考察了开口的平移。当开口被向上移动时，策略有效地跟踪了开口：四旋翼在接近开口平面的同时随之上升，最终成功穿过开口。

我们在仿真中进行了对照实验，结果见图 3B。三种实验情形分别考察开口的水平单向运动、水平双向运动和向下运动。无论开口以何种模式运动，策略均展现出稳定、鲁棒的跟踪能力。由开口中心在图像空间中的轨迹可见，四旋翼接近移动开口时，开口中心始终处于图像的水平中心线附近，表明所学策略能够在整个机动过程中有效保持与目标的视觉对准。

为了解策略未在动态开口场景中显式训练却仍能穿越这类开口的原因，我们进行了对照消融实验，对比在蒸馏时使用和不使用域随机化的策略。两种策略均由同一个采用域随机化训练的强化学习专家指导。第一项实验评估了不同开口朝向下可成功穿越的开口最大移动速度。初始条件保持一致：四旋翼从距开口 5 米处起飞，开口中心对准视场中心。开口沿其平面内平行于地面的方向匀速侧移，各试验的速度以 $0.25\ \mathrm{m/s}$ 为步长变化。图 3C 显示两种策略之间存在明显的性能差距：采用域随机化的策略对动态目标的适应能力显著更强。此外，在极高速度下（$\geq 3\ \mathrm{m/s}$），用域随机化蒸馏的策略仍能将开口中心保持在视场中，而不使用域随机化的策略下，开口中心的轨迹很快偏出了视场。由此我们认为，域随机化是实现这种反应式行为的关键：它拓宽了训练时的观测序列分布，使之覆盖四旋翼和目标之间多种不同的相对运动模式。

<figure class="paper-figure"><img src="files/figures/original-3.webp" alt="Figure 3" loading="lazy"></figure>

**图 3．动态开口穿越。**（A）飞行过程中穿越动态开口的连续画面。每行从左至右按时间顺序排列。第（i）行展示穿过转动开口的画面，第（ii）行展示穿过向上移动开口的画面。半透明框表示开口先前的位置。（B）针对三种开口运动模式的仿真试验。情形 1 至 3 分别为开口水平单向移动、水平双向移动和向下移动。上部图示给出飞行过程的空间轨迹，着重显示四旋翼接近和穿过开口时的 $x$–$y$ 视图（情形 1 和 2）与 $y$–$z$ 视图（情形 3）。中部图示绘出开口和四旋翼各自沿 $y$ 轴（情形 1 和 2）或 $z$ 轴（情形 3）的速度，以及两者沿 $y$ 轴的位置差 $y_{\mathrm{gap}}-y_{\mathrm{quad}}$（情形 1 和 2）或沿 $z$ 轴的位置差 $z_{\mathrm{gap}}-z_{\mathrm{quad}}$（情形 3）。带竖直和水平中心线的图像空间示意图展示矩形开口中心投影到图像空间的轨迹，省略了四旋翼距开口平面不足 0.5 米的数据。（C）使用和不使用域随机化时的能力上限。柱状图展示各开口朝向下仍可成功穿越的最大开口速度。两幅带竖直和水平中心线的图像空间图展示开口高速移动（$3$–$5\ \mathrm{m/s}$）时，采用和不采用域随机化训练的策略所对应的开口中心投影轨迹；轨迹点由最浅到最深对应从最早到最晚。

### 小净空连续窄口穿越

相比穿越单个开口，连续穿越彼此紧邻的开口对强化学习的探索和实机部署都提出了更高的要求。本节展示在现实环境中仅凭机载感知实现的精确连续窄口穿越（见补充视频 S3）。

我们设计了由两个或三个 20 厘米 × 60 厘米矩形开口组成的赛道，并利用轨迹优化方法确认存在可行的开环解。训练期间，对各赛道配置中的开口姿态和位置做小幅随机化。这样，实机部署时就无需高精度测量各开口之间的相对位置和朝向。图 4 展示了赛道配置、策略生成的运行轨迹（图 4A），以及记录的状态（图 4B）和控制指令（图 4C）。表 S1 对训练所用的赛道配置作了定量说明。

赛道 1 至 3 各有两个开口。以赛道 1 为例，两开口的横滚倾斜角之差约为 75°，间距仅 0.8 米，策略将横滚角速度指令推至预设上限 $6\ \mathrm{rad/s}$，成功穿过第二个开口，如图 4 中相应的指令曲线所示。赛道 2 的第一个开口倾斜了 60°，四旋翼在穿越时急剧横滚至约 60°，受向下的重力加速度影响，难免暂时无法维持高度。因此，策略必须精确把握横滚时机：如图 4C 所示，只有在接近第一个开口时，策略才开始将横滚角速度指令提高到预设上限；待整个机体穿过第一个开口，便立即增大推力，避免高度下降过多，确保安全穿过第二个开口。

赛道 4 至 6 各有三个开口，其中赛道 5 和 6 的开口在横向上错开。对于这类赛道，四旋翼除了需要准确调整姿态，还必须精细地做横向机动才能成功穿越。尽管如此，策略仍能在关键时刻执行精确的姿态机动并调节速度，控制四旋翼以很高的重复性通过这些开口。图 4B 给出了硬件在环设置下仿真与实机的对比：两者的运行轨迹相似，差异保持有界而非持续累积，验证了策略的闭环控制能力。

<figure class="paper-figure"><img src="files/figures/original-4.webp" alt="Figure 4" loading="lazy"></figure>

**图 4．小净空连续开口穿越。**（A）策略在六条不同赛道上的自主运行轨迹，每条赛道包含两个或三个彼此紧邻的开口。（B）赛道 4 和赛道 5 的实机与仿真轨迹对比（位置和速率）；实机数据在硬件在环设置下记录。轨迹颜色代表速率。（C）赛道 1、2 和 4 的试验中，策略输出和实测的系统响应。图中，“Ref”代表策略输出，“Resp”代表相应量的实测响应。色块标记的时段如下：“Approach Gap 1”是穿越第一个开口之前的接近时段；“Gap 1–2”是第一个开口和第二个开口之间的时段；“Gap 2–3”是第二个开口和第三个开口之间的时段。

### 穿越各种几何形状的狭窄可通行区域

在现实场景中，开口的几何形状多种多样，最优穿越朝向并不总是显而易见，因此需要针对不同形状的开口训练策略。本节展示针对多种可通行区域几何形状和地标外观而训练的策略。狭窄可通行区域的几何参数见表 S2。图 5A 展示穿越实体三角形开口和平行四边形开口的运行轨迹，更多不同倾斜角下的试验见补充视频 S4。图 5B 展示了穿越椭圆形、菱形和拱形开口的仿真演示。更多完整的仿真轨迹见图 S1。

对于三角形开口，我们观察到，相对于开口的穿越朝向高度一致：四旋翼将机体系的 $x$–$y$ 平面调整至与三角形最长边平行，如图 5A 所示。图 5C 对这一行为做了定量验证：无论仿真还是实机试验，角度偏差均很小，多数小于 5°。相比之下，图 5C 显示穿越平行四边形开口时的朝向呈现多峰分布。四旋翼倾向于选择两种朝向之一：与平行四边形的长边对齐，或者与其长对角线对齐。当平行四边形的长边接近水平时，也会出现介于两者之间的朝向；图 5A 中一条穿越近水平倾斜的平行四边形开口的轨迹就展示了这种情况。

图 5C 还给出了穿越拱形开口时的位姿统计分布。与其他开口相比，相对穿越位姿的分布更分散，反映了拱形开口的可行穿越空间对机体朝向的几何约束相对较弱。基于顶点的状态估计方法（例如透视 $n$ 点法（39））需要手动设计特征，对椭圆形或拱形地标也难以奏效。与此不同，本文提出的灵活的感觉运动策略学习方法无需手工特征，即可自动从地标观测中提取表征，因而更易于在实际应用中推广到一般的视觉地标。

<figure class="paper-figure"><img src="files/figures/original-5.webp" alt="Figure 5" loading="lazy"></figure>

**图 5．穿越不同几何形状的狭窄开口。**（A）自主穿越实体三角形和平行四边形开口的运行轨迹，突出显示四旋翼穿越开口时的状态。（B）穿越椭圆形、菱形和拱形开口的仿真运行轨迹。用 Blender（64）对轨迹进行可视化，突出显示四旋翼穿越时的画面，其他轨迹点以白色遮罩显示。穿越画面对应轨迹上距离开口平面最近的点。（C）仿真和硬件在环（实机）实验中，相对于开口的穿越横滚角分布。用于统计分析的参考角在图中按开口类型标出。每个点代表一次运行。小提琴图的宽度表示经验分布的核密度估计；内嵌箱体表示四分位距（IQR），中心线表示中位数，须线延伸至 $1.5\times\mathrm{IQR}$。每种开口均进行了 16 次实机运行和 56 次仿真运行。

### 策略学习与仿真到现实迁移的关键要素

除了基本的教师—学生强化学习框架，我们还采用了两类训练技术，分别应对策略学习效率低和仿真与实机之间的性能差距。本节通过消融实验验证这些要素的必要性。

#### 有引导的重置

狭窄开口限制了可行解空间，可能使标准强化学习算法的探索效率低下。为此，我们提出了有引导的重置（IR）方案，有针对性地将智能体初始化到有助于有效探索的状态。图 6A 展示了两项强化学习任务在采用和不采用 IR 时成功率的变化。图 6A-i 是穿越任意横滚朝向的 60 厘米 × 20 厘米矩形开口的训练结果；图 6A-ii 为包含三个紧邻开口的赛道 5 的训练结果（见“小净空连续窄口穿越”一节）。

对于单个矩形开口，在 10 亿（1 G）样本的预算内，不采用 IR 的策略学习最终达到的最高平均成功率为 70%，而达到这一水平所需的样本约为采用 IR 时的三倍。在同样 10 亿样本的预算内，采用 IR 的平均成功率约为 96%，有效缓解了低容差控制问题固有的探索困难。最佳性能通常出现在样本量达到 10 亿至 12 亿时。因此，在我们所用的设备条件下（见“方法概述”一节），强化学习阶段耗时约 1.5 小时。

对于赛道 5 上的连续穿越任务，若不采用 IR，策略无法找到成功穿越第二个狭窄开口的可行解：开口前必须减速，但这与即时奖励的设置相冲突，使强化学习算法（40）陷入优先获取即时前进奖励的次优解（见补充材料“奖励公式”一节）。启用 IR 后，强化学习智能体从更能提供探索线索的状态开始一轮训练，因此在早期探索中会遇到更多高回报状态，并获得关于不同动作序列长期后果的更丰富反馈。更广的状态覆盖使策略得以找到减速方案，摆脱局部最优。

#### 仿真到现实的迁移技术

如“面向目标条件下精确高动态机动的仿真到现实迁移”一节（下称“仿真到现实迁移”一节）所述，我们应用了多种随机化技术，以在实机部署中实现很高的重复性。本节对其中一些随机化组成项进行消融，以确定各项对性能的贡献。具体来说，我们分别去掉了扰动力（PF）、响应随机化（RR，使用“仿真到现实迁移”一节所述的因子 $c$ 实现）和响应参数随机化（RPR，即对该节所述、经过标定的底层控制延迟参数 $h$ 进行随机化）。图 6B 展示去掉不同组成项时的典型失败案例。该实验的初始位置分布和更多详细结果见图 S4。

图 6C 的结果表明，去掉任意单个随机化组成项，对强化学习策略性能的影响都不大；但值得注意的是，同样的消融可能降低蒸馏策略的性能。如图 6C 所示，所有蒸馏策略均由同时使用 RR 和 PF 训练的强化学习策略监督。蒸馏策略在仿真到现实迁移中对随机化设计更敏感，可能是因为它的运行条件更具挑战性：它必须在缺乏显式位置或速度反馈的情况下处理部分可观测问题，而带噪的历史观测以及仿真与现实之间的动力学差异，均可能通过仿真中学得、用于提取决策线索的潜在表征影响当前决策。图 6B 所示的失败模式可归为两类：一是横向偏差导致与开口长边碰撞；二是在姿态调整时掉高，导致与短边碰撞。图 6C 还表明，在另外两种随机化技术均已采用的情况下，采用 RPR 对实机性能没有明显影响。

<figure class="paper-figure"><img src="files/figures/original-6.webp" alt="Figure 6" loading="lazy"></figure>

**图 6．策略学习与仿真到现实迁移的关键要素消融。**（A）IR 策略消融。（i）展示在矩形开口上进行强化学习训练时成功率的变化。实线和阴影区域分别表示三次试验的均值和标准差。（ii）展示包含三个开口的赛道 5 上成功率的变化。在（ii）中，图例“1 gap”“2 gaps”和“3 gaps”分别表示成功通过第一个、第二个和第三个开口的比率。（B）仿真到现实迁移技术的消融研究。图中可视化展示了不同随机化设置下的若干失败案例，包括使用所有随机化组成项，以及分别去掉 PF、RR 或 RPR 的设置。这些案例对应倾斜 60° 开口的测试点 4 和倾斜 80° 开口的测试点 8。测试点配置见图 S4。（C）消融研究的定量结果，显示不同随机化组成项对倾斜 30°、60° 和 80° 的三种开口设置下成功率的影响。每行代表一种组合；在 $A(B)$ 中，$A$ 表示具体的随机化类型（RR、PF 或 RPR），$B$ 表示其施加阶段（RL 为强化学习阶段，Dist 为蒸馏阶段，RL + Dist 为两阶段均施加）。$\surd$ 表示启用该组成项，$\times$ 表示禁用。

### 与参考基线系统的性能比较

为比较不同系统的性能，并验证所提方法在哪些能力上超越现有系统，我们实现了两项有代表性的既有基线。基线 1［Wang 等（12）］利用已知的开口位置和姿态，构建纳入 $SE(3)$ 几何约束和动力学约束的轨迹优化问题。该方法生成参考轨迹，由使用外部动作捕捉系统提供全状态反馈的底层控制器进行跟踪。基线 2［Falanga 等（14）］不依赖外部定位，也不需要事先知道开口朝向，即可穿越狭窄开口。它用视觉惯性融合进行状态估计，通过矩形和点检测提取开口角点，再由透视 $n$ 点法估计位姿。专门设计的轨迹生成方案支持快速在线重规划，在 8 厘米净空下可穿越倾斜角最高 45° 的开口（14）。在该系统中，四旋翼越接近开口，定位方法的精度越高。

图 7A 可视化展示了不同方法的运行轨迹。学习策略和基于模型的轨迹优化所生成的轨迹在形态上明显不同，主要源于两者的优化建模不同。例如，与强化学习的奖励方案不同，基线规划器没有加入确保开口可见的 $SE(3)$ 感知约束。为提高轨迹生成的稳定性和实机跟踪性能，它们还需要在避碰约束之外增加辅助位置或速度约束。

图 7B 和 7C 分别包含基于特权状态的基线和基于视觉的基线。其中，图 7B 还给出了用基线 1 的同一底层控制器跟踪基线 2 所用方法（41）生成的轨迹时的结果。基线 2 的轨迹生成方法在倾斜角为 80° 时无法生成满足动力学约束的可行轨迹，因此其结果只展示到 60°。图 7B 对应的实验设置与“仿真到现实的迁移技术”一节相同。

图 7B 的结果显示，尽管蒸馏策略依赖间接视觉观测且不使用外部定位，成功率仍与使用特权信息的轨迹跟踪方法相当或更高。在给定的开口尺寸下，其成功率略低于使用特权信息的强化学习策略。在某些初始条件下（即图 S4 中的测试点 1），轨迹规划器生成了难以跟踪的畸变或不可行轨迹，我们未在图中绘出这些轨迹。

图 7C 在相同视觉条件下对比了蒸馏策略和基线 2，两者均在硬件在环实验中使用二值图像。为满足基线 2 持续观测角点的要求，我们使用 120° 的视场和 512 × 512 像素的分辨率（原分辨率为 320 × 256 像素），并重新训练蒸馏策略，以确保比较公平。当初始距离 $d_0$ 较大时，基线 2 在多数试验中失败，并出现明显的位置误差。四旋翼接近开口时，角点离开视场，重规划随之停止。因此，如文献（14）所述，在从接近转为穿越的过渡时刻，必须同时保证准确的状态估计和精确的跟踪；任一条件不满足都会累积为穿越误差。实验中经常观察到超过 5 厘米的跟踪误差，可能源于模块间的延迟以及动力学模型的简化。该系统在过渡点对位置、速度和加速度施加硬约束，有时因而难以在飞行中求得满足动力学约束的可行解，导致最后一次成功重规划不得不在离开口更远、状态估计噪声更大的位置完成。我们在补充材料“基线系统的实现与讨论”一节演示了这一重规划局限。相比之下，所提方法通过在随机化仿真中根据运行结果学习并进行端到端优化，避免了手工设计带来的偏差，从而缓解了显式误差传播和模型失配问题。

<figure class="paper-figure"><img src="files/figures/original-7.webp" alt="Figure 7" loading="lazy"></figure>

**图 7．基线方法的性能评估。**（A）基线 1（12）和基线 2（14）规划器的轨迹跟踪情况，以及蒸馏后的视觉策略实际执行的轨迹。（B）各情形下的穿越位置、相对于开口的倾角偏差，以及九次试验的成功率。基线 1 和基线 2 均为使用特权状态信息进行轨迹生成与跟踪的方法；“Ours”指蒸馏后的视觉策略；“Ours (RL)”指使用特权信息的强化学习策略。箱线图中，箱体表示四分位距（IQR），中央线表示中位数，须延伸至 1.5 倍四分位距，菱形标记表示均值，圆形标记表示离群值。每个点对应一次独立试验。基线 1 的样本量为 16（60° 和 80° 各八次；每个倾角下，均有一个测试点因规划器未能生成可行轨迹而被排除）；基线 2 的样本量为 8（仅 60°；一个测试点因规划器未能生成可行轨迹而被排除）；本文方法的样本量为 18（60° 和 80° 各九次）。（C）在仅使用机载感知的设置下，比较本文方法与基线 2 的穿越位置、相对于开口的倾角偏差，以及成功试验随距开口初始距离 $d_0$ 的分布。每种方法在每个条件下的样本量均为九。箱线图各元素的含义与（B）相同。

<h2 id="discussion">讨论</h2>

本研究提出的感觉运动策略学习方法拓展了欠驱动多旋翼飞行器自主完成精准、高动态机动的能力。然而，在机器人领域，模块化控制架构广泛用于学术研究（42、43）和工业解决方案（44、45），便于不同开发团队开展研发。在这一范式下，当机器人必须仅依赖机载感知实现自主精准控制时，实践中往往会遇到困难：工程师需要仔细调校各个模块，以抑制误差累积；而且，系统可能找不到一组在整个任务空间内都能稳定发挥作用的统一参数。本研究的结果表明，基于直接感觉运动映射的控制器有望免去为实现近乎完美的状态估计和精确轨迹跟踪所需的反复精细调校。该方法更易部署，主要得益于从经验中学习、端到端优化和仿真随机化。由此得到的策略能够从观测中提取鲁棒的任务相关表征，而不必依赖状态估计之类的固定模块接口，也不会因手工设计而引入可能导致次优结果的人为偏差。

能否将已展示的能力推广到一般的非结构化环境，仍是本研究的主要局限，也是长期目标。要实现这一目标，首先需要摆脱本研究借助人工地标构建的简化感知设置；在该设置中，通过颜色阈值分割或轻量级学习式分割即可提取视觉掩膜。在更一般的感知场景中，一种做法是部署鲁棒的通用视觉基础模型（46），利用自然特征识别并跟踪可穿越的开口。然而，高动态飞行要求感知系统以高频率、低延迟运行，现有模型很难在机载算力预算内满足这一要求。另一种做法是直接从深度图像（47）或激光雷达（LiDAR）（48）等原始传感数据中学习。这使得从仿真直接迁移到现实成为可能，但也带来了如何实时从高维数据中提取紧凑且可泛化的表征这一难题。从算法设计角度看，现有框架也可自然地扩展到更通用的精准、高动态全身机动：可用自由空间的低维表征［例如凸多面体（49、50）］作为理想观测的替代表示，以提高强化学习训练效率；而策略蒸馏不受输入模态限制，因而可在后续引入多种传感器输入。尽管如此，根本挑战依然存在：如何打破精度与泛化之间的两难（51），使出色的特定场景表现与广泛的适用性不再相互排斥，仍是机器人学习领域的一项重大挑战。我们认为，这一方向值得研究界长期投入。

另一方面，仿真与现实之间的差异也会限制可实现的精度。例如，能在仿真中完成连续开口赛道的策略，在条件相匹配的真实环境中仍可能失败（见补充材料“连续开口穿越的失败模式”一节）。一种有前景的做法是在实物平台上进行交互式学习（23、52、53），即在真实环境中对仿真训练得到的策略进行微调。“结果”部分采用的硬件在环（HIL）设置借助外部定位生成合成的外部感知观测，不设置实体开口，因此既可降低真实飞行测试中的碰撞风险，又可在真实动力学条件下进行学习。不过，这一方法无法消除外部感知在仿真与现实之间的差距，且仍受外部定位设备覆盖范围的限制。

<h2 id="methods">材料与方法</h2>

### 方法概述

我们遵循通用的仿真到现实在线策略学习范式，使用仿真样本训练神经网络策略，再以零样本方式将策略部署到实体四旋翼飞行器上（54、55）。具体而言，我们采用了教师–学生训练方法（31），也称策略蒸馏（28）。如图 8 所示，原始强化学习（RL）问题被建模为一个以像素为基础、通过循环结构处理观测的部分可观测马尔可夫决策过程（POMDP）。我们将其拆分为两个子问题：首先是具有低维替代观测空间的马尔可夫决策过程（MDP），其次是一个从原始观测空间端到端映射到最优动作的监督学习（SL）问题。具体来说，我们设计了一个理想观测空间，并构造了一个 MDP 来近似原始 POMDP。如果该 MDP 的最优解与 POMDP 的最优解足够接近，那么通过监督学习将 MDP 的解蒸馏为一个在原始观测空间中运行的策略，就有可能近似恢复原问题的最优解（24）。

我们使用 Intel i9-14900K 中央处理器计算两个阶段各控制步之间的状态转移，并生成强化学习阶段的观测；使用 NVIDIA RTX 4090 图形处理器执行两个阶段的神经网络优化，并生成蒸馏阶段的图像。

<figure class="paper-figure"><img src="files/figures/original-8.webp" alt="Figure 8" loading="lazy"></figure>

**图 8．策略学习与部署流程。** 我们采用两阶段的仿真到现实策略学习方法，智能体通过与仿真环境交互来学习策略。首先，如“强化学习阶段”所示，强化学习策略利用有引导的重置（IR）策略展开探索，学习如何求解基于理想观测的 MDP。随后，如“蒸馏阶段”所示，通过监督学习将强化学习策略的行为蒸馏到一个循环神经网络策略中（图中称为蒸馏策略）。蒸馏后的策略无需微调即可直接部署到四旋翼飞行器上。一旦穿越预测头判定飞行器已完成开口穿越，系统便触发恢复程序，使四旋翼飞行器恢复稳定。

### 基于替代观测的强化学习

#### 观测空间与动作空间

我们沿开口边缘均匀采样 $n_g$ 个三维点 $g_t$，以此替代图像观测 $I_t$；本研究中 $n_g=32$，$t$ 表示时刻。在连续穿越多个开口时，只向策略输入即将穿越的那个开口所对应的点。只有四旋翼飞行器的整个碰撞体都穿过当前开口所在平面后，输入才会切换到下一个开口的点。理想观测还包含实际部署时无法获取的特权信息，即机体坐标系下的线速度 $v_t$。此外，飞行器姿态和上一步动作 $a_{t-1}$ 也作为输入。输出是由飞行控制器执行的底层控制指令 $a_t\coloneqq[T_t,\omega_t^x,\omega_t^y,\omega_t^z]$，即总推力 $T_t$ 和绕机体三个轴的角速度 $\omega_t^x$、$\omega_t^y$、$\omega_t^z$。对于“穿越不同几何形状的狭窄可通行区域”一节涉及的所有几何形状，我们联合训练了一个强化学习策略，使用先前针对任意滚转角的矩形开口训练得到的行动网络（actor）和评估网络（critic）初始化，而不是为每种开口形状分别从头训练策略。这种通用的开口点集表征向策略提供了可通行区域的几何信息，既支持联合训练，也促进不同任务变体之间的知识迁移，从而使强化学习训练更易扩展。

#### 奖励信号

强化学习求解的优化问题形式如下：

$$
\max_{\pi}\,\mathbb{E}_{a_t\sim\pi(\cdot\mid o_t)}\!\left[\sum_t\gamma^t r_t\right].
$$

其中，$\mathbb{E}$、$o$ 和 $\gamma$ 分别表示期望、观测和折扣因子；即时奖励 $r_t$ 应根据待求解的控制问题设计。本研究所用的奖励包括作为主要分量的精度奖励、塑形奖励、平滑性奖励、蒸馏正则化奖励，以及速度约束项。各奖励分量的公式见补充材料“奖励公式”一节。我们保守地将四旋翼飞行器的碰撞体建模为一个 34 厘米 × 34 厘米 × 11 厘米的长方体；只有当碰撞体无碰撞地穿越开口时，行动网络才能获得精度奖励。塑形奖励鼓励飞行器朝开口飞行，以帮助探索。平滑性奖励惩罚相邻控制步之间的动作变化，并限制动作幅度。这些奖励使飞行机动平顺自然，有助于从仿真迁移到现实。蒸馏正则化奖励鼓励飞行器主动探测开口，以确保强化学习策略所用的大部分输入信息在蒸馏阶段都能从观测中推断出来。当飞行器速度超过限值时，速度约束项施加惩罚；本研究将限值设为 4 米/秒。

#### 策略表征

策略的行动网络和评估网络均采用由简单的开口点编码器和前馈输出网络组成的神经网络。点编码器以开口点为输入，是一个在中间层加入全局最大池化的多层感知机（MLP），用于编码对点的排列顺序不敏感的特征（56）。前馈网络也是多层感知机，它将点特征与其他观测融合并输出动作。策略架构的细节见图 S5A。

#### 有引导的重置

为了引导强化学习的探索分布，我们在仿真训练中将四旋翼飞行器初始化到信息丰富的状态，而不是在每个回合都将其重置到起飞后的悬停状态。我们在先前工作中提出的一种基于商空间的轨迹优化方法（12），利用简化的微分平坦模型，能够在四旋翼飞行器倾斜后的碰撞体与开口之间的 $\mathrm{SE}(3)$ 几何约束下，高效生成全状态轨迹。通过精心设计飞行走廊并调整参数，我们用该方法生成穿越狭窄开口的轨迹。收集这些轨迹组成离线数据集后，我们在规划轨迹上采样状态（位置、速度和姿态），用以初始化飞行器。

这一重置策略的原理很直观：高质量轨迹使探索集中在关键状态附近，从这些状态启动回合，随机探索动作更有可能得到高奖励。如果策略学会在从信息丰富的状态出发时获得高回报，那么以后遇到相似状态时，就更有可能生成完整的无碰撞轨迹，从而有效引导实际探索的状态分布。这种引导方式使策略能够学到更鲁棒的解，而不只是模仿在简化的确定性动力学下由局部优化得到、次优程度不定的轨迹。

#### 策略优化

开口的替代观测所需计算量低，因此能够高效地生成数据来训练强化学习策略。我们使用近端策略优化（PPO）算法（40）优化策略。行动网络和评估网络不共享参数。强化学习训练的超参数设置见表 S3。

### 通过交互式模仿学习蒸馏观测空间

#### 观测空间与动作空间

我们以分辨率为 320 × 256 像素的开口掩膜图像作为图像观测，并将直接从机载飞行控制器读取的滚转角和俯仰角作为本体感知输入。这一选择受到先前工作的启发（57、58）：相关研究采用类似的对象级视觉掩膜，在尽量减少信息损失的同时简化图像数据处理。连续穿越多个开口时，我们只在输入图像中计算四旋翼飞行器即将穿过的那个开口的掩膜。只有当前开口变得无法检测时，程序才会检测下一个开口的掩膜，因为这表明飞行器已经十分接近或正在穿过当前开口所在的平面。

除四维控制指令外，输出动作还包含一个额外维度，用于判断整个碰撞体是否已穿过开口平面，并据此在真实实验中触发恢复程序。该输出头给出的数值介于 $-1$ 与 $1$ 之间：负值表示飞行器的碰撞体尚未完全穿过开口平面，正值表示已经完全穿过。这个输出头的监督信号可直接在仿真器中计算。

#### 策略表征

如图 8 所示，当前输入图像 $I_t$ 由卷积神经网络（CNN）模块编码。得到的视觉特征与姿态测量值和上一步动作拼接后，输入单层门控循环单元（GRU），以利用历史观测维持信念状态（38）。随后的前馈 MLP 模块将 GRU 输出的特征与姿态测量值及上一步动作融合，生成当前动作。策略架构的细节见图 S5B。

#### 策略优化

我们采用数据集聚合（DAgger）算法（32）作为训练监督学习策略的元算法。DAgger 是一种在线、交互式的模仿学习方法，在理论上（32）和实践中（52）均能有效缓解离线学习中的协变量偏移。我们采用 DAgger 的同策略（on-policy）变体，仅使用当前策略采集的样本进行策略优化。DAgger 训练的超参数见表 S3。

### 目标条件下精准、高动态机动的仿真到现实迁移

本研究所考察的机动容错空间很小，因此有必要探索有效的仿真到现实迁移技术。为实现迁移，我们基于系统辨识（59）和域随机化（55）的思想引入了以下技术。

#### 扰动力

对仿真中的四旋翼飞行器施加扰动，是提高训练所得策略部署成功率的关键因素之一。例如，在蒸馏阶段，我们希望防止策略学会完全依赖历史动作输入作出决策；否则，它可能过拟合仿真动力学（60、61），同时忽略信息保真度更高的视觉输入。不可观测的扰动力（PF）促使策略更多依赖视觉观测。具体而言，我们在每个轴向上以一定概率施加随机扰动力，持续数十个仿真步。扰动力的实现细节见补充材料“仿真与域随机化的实现”一节。

#### 飞行控制器响应仿真

准确模拟真实四旋翼飞行器的系统动力学，包括飞行控制器对指令的执行和螺旋桨产生推力的过程，并不容易（5）。对配备消费级飞行控制器的系统尤其如此，因为这类控制器采用复杂的机制来确保稳定性（36）。为此，我们仔细调校了飞行控制器的参数，使其对平滑参考指令的响应延迟相对一致。基于这一点，我们简化了总推力和机体角速度响应的仿真：直接利用真实数据拟合一组结构化参数，再根据历史参考推力和机体角速度指令模拟当前响应。具体而言，执行器响应的离散时间动力学定义为：

$$
\hat a_k^{(n)}=\frac{1}{w}\sum_{i=h^{(n)}}^{h^{(n)}+w-1}a_{k-i}^{(n)},\qquad n=0,1,2,3.
$$

其中，$\hat a_k\coloneqq[\hat a_k^{(0)},\hat a_k^{(1)},\hat a_k^{(2)},\hat a_k^{(3)}]$ 表示在离散时间步 $k$ 下执行器对总推力和机体角速度指令的响应。连续动力学依照文献（62），采用固定步长的四阶龙格–库塔法积分。$a_k\coloneqq[a_k^{(0)},a_k^{(1)},a_k^{(2)},a_k^{(3)}]$ 表示指令设定值，取策略最新输出的动作。参数 $h\coloneqq[h^{(0)},h^{(1)},h^{(2)},h^{(3)}]\in(\mathbb{N}^{+})^4$ 表示以离散时间步计的执行延迟，$w\in(\mathbb{N}^{+})^4$ 则表示用于模拟执行器响应低通滤波特性的平均窗口长度。

PX4 Autopilot 飞行控制器通过计算一个取值在 0 到 1 之间的油门量来实现总推力指令（36）。由于在仿真器中我们仅依据策略输出的历史推力指令模拟推力响应，因此，准确建立期望推力与油门量之间的映射，是缩小推力执行环节引入的仿真与现实差距的关键。我们所用的映射标定方法见补充材料“四旋翼系统的底层控制”一节。

#### 响应随机化

先前工作（20、63）在将策略输出输入动力学模型之前，先乘上随机因子以实现随机化。受此启发，我们提出在计算得到的飞行控制器响应中引入随机性，从而对四旋翼飞行器的动力学进行随机化。具体而言，随机化后的仿真响应为：

$$
\tilde a_k^{(n)}=\hat a_k^{(n)}\cdot c,\qquad c\in\mathcal{U}\bigl(1-c^{(n)},\,1+c^{(n)}\bigr),
$$

其中，$\mathcal{U}(\cdot,\cdot)$ 表示均匀分布。我们将随机化因子 $c$ 保持一段时间，例如数十个决策步，而不是每一步都重新采样。这使策略更有机会遇到未见过但与任务相关的状态，从而扩大其能够应对的状态范围。用于计算响应的拟合参数也以类似方式进行随机化。各随机化因子的取值见补充材料“仿真与域随机化的实现”一节。

#### 掩膜观测随机化

虽然我们使用掩膜图像作为视觉输入来缩小仿真与现实之间的差距，但两者的掩膜外观仍可能不一致。我们对采集的图像采用了两类域随机化。第一类是相机内参随机化，随机化因子在每个回合内保持不变。第二类是对渲染图像中每个由相邻像素组成的 $2\times 2$ 或 $4\times 4$ 方块，以各 50% 的概率取最大值或最小值，以生成带有边缘噪声的输入掩膜。我们观察到，这种随机化能提高实验的可重复性。

### 真实环境部署

在大多数实验中，我们使用彩色发光边框，以便通过 HSV（色相、饱和度、明度）分割稳健地计算掩膜；补充材料“使用学习式分割产生噪声更大的地标观测进行验证”一节还使用了一个分割模型。

真实环境实验分为两个阶段。收到触发信号后，机载计算机启动策略，控制四旋翼飞行器穿越开口，第一阶段由此开始。当负责检测开口穿越的神经网络输出头给出预定次数的正值（实验中设为四次）时，表明飞行器已成功穿过开口平面，系统随即进入第二阶段，并由恢复程序接管控制。在恢复阶段，比例–微分控制器利用飞行控制器的姿态反馈，使四旋翼飞行器恢复到俯仰角和滚转角均接近零的稳定姿态。随后，利用 PX4 飞行控制器内置的光流控制模块使飞行器减速并保持悬停。

### 统计分析

我们使用 Python 的 NumPy、pandas 和 Matplotlib 进行统计分析与可视化。每次策略执行均视为一次独立试验。成功率定义为同一条件下成功试验数除以总试验数。在真实环境实验中，若四旋翼飞行器完成指定的穿越任务、未触碰开口边界，并满足任务完成判据，则该次试验计为成功。在硬件在环和仿真实验中，根据记录的飞行器状态判断其是否无碰撞地穿过指定的可通行区域，据此判定试验是否成功。

文中针对每种开口几何形状定义了相应的穿越参考姿态。我们使用分布图对实测穿越姿态的经验分布进行描述性汇总。在小提琴图中，宽度表示经验分布的核密度估计；内嵌箱体表示四分位距（IQR），中央线表示中位数，须延伸至 1.5 倍四分位距，叠加的散点表示单次试验结果。在箱线图中，箱体表示四分位距，中央线表示中位数，须延伸至 1.5 倍四分位距，菱形标记表示均值，红色圆形标记表示离群值。

<h2 id="supplements">补充材料</h2>

补充材料 PDF 包含：

- 补充方法
- 图 S1 至 S15
- 表 S1 至 S4
- 算法 S1
- 参考文献（65–70）

本文的其他补充材料包括：

- 视频 S1 至 S5
- 数据文件 S1

<h2 id="references">参考文献与注释</h2>

题名附中文译名；作者、出版信息与英文题名保留原样，便于检索。第 65–70 条对应补充材料引文。

\[1\] D. Mellinger, N. Michael, V. Kumar, Trajectory generation and control for precise aggressive maneuvers with quadrotors. Int. J. Robot. Res. 31, 664–674 (2012).
题名译文：四旋翼飞行器精确高机动飞行的轨迹生成与控制

\[2\] C. Richter, A. Bry, N. Roy, “Polynomial trajectory planning for aggressive quadrotor flight in dense indoor environments” in Robotics Research: The 16th International Symposium ISRR (Springer, 2013), pp. 649–666.
题名译文：密集室内环境下四旋翼高机动飞行的多项式轨迹规划

\[3\] G. Ryou, E. Tal, S. Karaman, Multi-fidelity black-box optimization for time-optimal quadrotor maneuvers. Int. J. Robot. Res. 40, 1352–1369 (2021).
题名译文：时间最优四旋翼机动的多保真度黑箱优化

\[4\] P. Foehn, A. Romero, D. Scaramuzza, Time-optimal planning for quadrotor waypoint flight. Sci. Robot. 6, eabh1221 (2021).
题名译文：四旋翼航点飞行的时间最优规划

\[5\] E. Kaufmann, L. Bauersfeld, A. Loquercio, M. Müller, V. Koltun, D. Scaramuzza, Champion-level drone racing using deep reinforcement learning. Nature 620, 982–987 (2023).
题名译文：基于深度强化学习的冠军级无人机竞速

\[6\] Y. Ren, F. Zhu, G. Lu, Y. Cai, L. Yin, F. Kong, J. Lin, N. Chen, F. Zhang, Safety-assured high-speed navigation for MAVs. Sci. Robot. 10, eado6187 (2025).
题名译文：面向微型飞行器的安全保证高速导航

\[7\] I. Schiffner, H. D. Vo, P. S. Bhagavatula, M. V. Srinivasan, Minding the gap: In-flight body awareness in birds. Front. Zool. 11, 64 (2014).
题名译文：留意间隙：鸟类飞行中的身体感知

\[8\] P. Henningsson, Flying through gaps: How does a bird deal with the problem and what costs are there? R. Soc. Open Sci. 9, 211072 (2022).
题名译文：穿越间隙：鸟类如何应对这一难题及其代价

\[9\] M. A. Badger, K. McClain, A. Smiley, J. Ye, R. Dudley, Sideways maneuvers enable narrow aperture negotiation by free-flying hummingbirds. J. Exp. Biol. 226, jeb245643 (2023).
题名译文：侧向机动使自由飞行的蜂鸟得以通过狭窄孔径

\[10\] T. E. Martin, Nest predation and nest sites: New perspectives on old patterns. Bioscience 43, 523–532 (1993).
题名译文：巢捕食与巢址选择：旧格局的新见解

\[11\] S. K. Robinson, F. R. Thompson III, T. M. Donovan, D. R. Whitehead, J. Faaborg, Regional forest fragmentation and the nesting success of migratory birds. Science 267, 1987–1990 (1995).
题名译文：区域森林破碎化与候鸟筑巢成功率

\[12\] Z. Wang, X. Zhou, C. Xu, F. Gao, Geometrically constrained trajectory optimization for multicopters. IEEE Trans. Robot. 38, 3259–3278 (2022).
题名译文：多旋翼飞行器的几何约束轨迹优化

\[13\] G. Loianno, C. Brunner, G. McGrath, V. Kumar, Estimation, control, and planning for aggressive flight with a small quadrotor with a single camera and IMU. IEEE Robot. Autom. Lett. 2, 404–411 (2016).
题名译文：单目相机与惯性测量单元下小型四旋翼高机动飞行的估计、控制与规划

\[14\] D. Falanga, E. Mueggler, M. Faessler, D. Scaramuzza, “Aggressive quadrotor flight through narrow gaps with onboard sensing and computing using active vision” in Proceedings of the 2017 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2017), pp. 5774–5781.
题名译文：基于主动视觉与机载感知计算的四旋翼穿越狭窄间隙高机动飞行

\[15\] J. Lin, L. Wang, F. Gao, S. Shen, F. Zhang, “Flying through a narrow gap using neural network: An end-to-end planning and control approach” in Proceedings of the 2019 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS) (IEEE, 2019), pp. 3526–3533.
题名译文：利用神经网络穿越狭窄间隙：端到端规划与控制方法

\[16\] C. Xiao, P. Lu, Q. He, Flying through a narrow gap using end-to-end deep reinforcement learning augmented with curriculum learning and sim2real. IEEE Trans. Neural Netw. Learn. Syst. 34, 2701–2708 (2021).
题名译文：基于课程学习与仿真到现实增强的端到端深度强化学习穿越狭窄间隙飞行

\[17\] M. Bloesch, S. Omari, M. Hutter, R. Siegwart, “Robust visual inertial odometry using a direct EKF-based approach” in Proceedings of the 2015 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS) (IEEE, 2015), pp. 298–304.
题名译文：基于直接 EKF 方法的鲁棒视觉惯性里程计

\[18\] S. Leutenegger, S. Lynen, M. Bosse, R. Siegwart, P. Furgale, Keyframe-based visual-inertial odometry using nonlinear optimization. Int. J. Robot. Res. 34, 314–334 (2015).
题名译文：基于非线性优化的关键帧视觉惯性里程计

\[19\] R. Smith, M. Self, P. Cheeseman, “Estimating uncertain spatial relationships in robotics” in Autonomous Robot Vehicles (Springer, 1990), pp. 167–193.
题名译文：机器人学中不确定空间关系的估计

\[20\] Y. Song, A. Romero, M. Müller, V. Koltun, D. Scaramuzza, Reaching the limit in autonomous racing: Optimal control versus reinforcement learning. Sci. Robot. 8, eadg1462 (2023).
题名译文：达到自主竞速的极限：最优控制与强化学习的对比

\[21\] Y. Ren, S. Liang, F. Zhu, G. Lu, F. Zhang, “Online whole-body motion planning for quadrotor using multi-resolution search” in Proceedings of the 2023 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2023), pp. 1594–1600.
题名译文：基于多分辨率搜索的四旋翼在线全身运动规划

\[22\] Y. Hu, J. Yang, L. Chen, K. Li, C. Sima, X. Zhu, S. Chai, S. Du, T. Lin, W. Wang, L. Lu, X. Jia, Q. Liu, J. Dai, Y. Qiao, H. Li, “Planning-oriented autonomous driving” in Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR) (IEEE, 2023), pp. 17853–17862.
题名译文：面向规划的自动驾驶

\[23\] S. Levine, C. Finn, T. Darrell, P. Abbeel, End-to-end training of deep visuomotor policies. J. Mach. Learn. Res. 17, 1–40 (2016).
题名译文：深度视觉运动策略的端到端训练

\[24\] A. Agarwal, A. Kumar, J. Malik, D. Pathak, “Legged locomotion in challenging terrains using egocentric vision” in Proceedings of the 6th Conference on Robot Learning (CoRL), K. Liu, D. Kulic, J. Ichnowski, Eds., vol. 205 of Proceedings of Machine Learning Research (PMLR, 2023), pp. 403–415.
题名译文：基于第一人称视觉的复杂地形足式运动

\[25\] I. Geles, L. Bauersfeld, A. Romero, J. Xing, D. Scaramuzza, “Demonstrating agile flight from pixels without state estimation” in Robotics: Science and Systems Proceedings (RSS), D. Kulic, G. Venture, K. Bekris, E. Coronado, Eds. (RSS Foundation, 2024).
题名译文：无需状态估计的像素级敏捷飞行演示

\[26\] R. S. Sutton, A. G. Barto, Reinforcement Learning: An Introduction (MIT Press, ed. 1, 1998).
题名译文：强化学习导论

\[27\] M. L. Minsky, Theory of Neural-Analog Reinforcement Systems and Its Application to the Brain-Model Problem (Princeton Univ. Press, 1954).
题名译文：神经模拟强化系统理论及其在脑模型问题上的应用

\[28\] A. A. Rusu, S. G. Colmenarejo, C. Gulcehre, G. Desjardins, J. Kirkpatrick, R. Pascanu, V. Mnih, K. Kavukcuoglu, R. Hadsell, Policy distillation. arXiv:1511.06295 [cs.LG] (2015).
题名译文：策略蒸馏

\[29\] D. J. Herzfeld, P. A. Vaswani, M. K. Marko, R. Shadmehr, A memory of errors in sensorimotor learning. Science 345, 1349–1353 (2014).
题名译文：感觉运动学习中的误差记忆

\[30\] A. Suhaimi, A. W. H. Lim, X. W. Chia, C. Li, H. Makino, Representation learning in the artificial and biological neural networks underlying sensorimotor integration. Sci. Adv. 8, eabn0984 (2022).
题名译文：感觉运动整合所依赖的人工与生物神经网络中的表征学习

\[31\] D. Chen, B. Zhou, V. Koltun, P. Krähenbühl, “Learning by cheating” in Proceedings of the Conference on Robot Learning (CoRL), J. Kober, F. Ramos, C. Tomlin, Eds., vol. 155 of Proceedings of Machine Learning Research (PMLR, 2020), pp. 66–75.
题名译文：以作弊方式学习

\[32\] S. Ross, G. Gordon, D. Bagnell, “A reduction of imitation learning and structured prediction to no-regret online learning” in Proceedings of the International Conference on Artificial Intelligence and Statistics (AISTATS) (JMLR, 2011), pp. 627–635.
题名译文：将模仿学习与结构化预测简化为无悔在线学习

\[33\] D. Mellinger, V. Kumar, “Minimum snap trajectory generation and control for quadrotors” in Proceedings of the 2011 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2011), pp. 2520–2525. 15 of 16
题名译文：四旋翼飞行器的最小加加速度轨迹生成与控制

\[34\] M. O’Connell, G. Shi, X. Shi, K. Azizzadenesheli, A. Anandkumar, Y. Yue, S.-J. Chung, Neural-fly enables rapid learning for agile flight in strong winds. Sci. Robot. 7, eabm6597 (2022).
题名译文：Neural-Fly：强风条件下敏捷飞行的快速学习

\[35\] L. Bauersfeld, E. Kaufmann, P. Foehn, S. Sun, D. Scaramuzza, Neurobem: Hybrid aerodynamic quadrotor model. arXiv:2106.08015 [cs.RO] (2021).
题名译文：NeuroBEM：混合式四旋翼气动模型

\[36\] PX4 Autopilot, “Open source autopilot for drone developers”; https://px4.io/.
题名译文：面向无人机开发者的开源自动驾驶仪

\[37\] NVIDIA, NVIDIA Jetson modules (2025); https://developer.nvidia.com/embedded/jetson-modules.
题名译文：NVIDIA Jetson 系列模块

\[38\] T. Miki, J. Lee, J. Hwangbo, L. Wellhausen, V. Koltun, M. Hutter, Learning robust perceptive locomotion for quadrupedal robots in the wild. Sci. Robot. 7, eabk2822 (2022).
题名译文：野外四足机器人鲁棒感知运动学习

\[39\] R. M. Haralick, H. Joo, C.-N. Lee, X. Zhuang, V. G. Vaidya, M. B. Kim, Pose estimation from corresponding point data. IEEE Trans. Syst. Man Cybern. 19, 1426–1446 (1989).
题名译文：由对应点数据估计位姿

\[40\] J. Schulman, F. Wolski, P. Dhariwal, A. Radford, O. Klimov, Proximal policy optimization algorithms. arXiv:1707.06347 [cs.LG] (2017).
题名译文：近端策略优化算法

\[41\] M. W. Mueller, M. Hehn, R. D’Andrea, A computationally efficient motion primitive for quadrocopter trajectory generation. IEEE Trans. Robot. 31, 1294–1310 (2015).
题名译文：一种用于旋翼飞行器轨迹生成的计算高效运动基元

\[42\] S. Kuindersma, R. Deits, M. Fallon, A. Valenzuela, H. Dai, F. Permenter, T. Koolen, P. Marion, R. Tedrake, Optimization-based locomotion planning, estimation, and control design for the atlas humanoid robot. Auton. Robots 40, 429–455 (2016).
题名译文：Atlas 人形机器人的基于优化的运动规划、状态估计与控制设计

\[43\] X. Zhou, X. Wen, Z. Wang, Y. Gao, H. Li, Q. Wang, T. Yang, H. Lu, Y. Cao, C. Xu, F. Gao, Swarm of micro flying robots in the wild. Sci. Robot. 7, eabm5954 (2022).
题名译文：野外微型飞行机器人集群

\[44\] Boston Dynamics, “Flipping the script with Atlas” (2020); https://bostondynamics.com/blog/flipping-the-script-with-atlas/.
题名译文：与 Atlas 一起翻转剧本

\[45\] A. Shashua, “Mobileye under the hood,” presentation slides for the Consumer Electronics Show (CES) 2022 (2022), https://static.mobileye.com/website/common/files/Mobileye-CES-2022-UnderTheHood+%28compressed%291.pdf.
题名译文：Mobileye 技术内幕

\[46\] A. Kirillov, E. Mintun, N. Ravi, H. Mao, C. Rolland, L. Gustafson, T. Xiao, S. Whitehead, A. C. Berg, W.-Y. Lo, P. Dollár, R. Girshick, “Segment anything” in Proceedings of the IEEE/CVF International Conference on Computer Vision (ICCV) (IEEE, 2023), pp. 4015–4026.
题名译文：分割一切

\[47\] Y. Zhang, Y. Hu, Y. Song, D. Zou, W. Lin, Back to Newton’s laws: Learning vision-based agile flight via differentiable physics. arXiv:2407.10648 [cs.RO] (2024).
题名译文：回归牛顿定律：通过可微物理学习基于视觉的敏捷飞行

\[48\] G. Xu, T. Wu, Z. Wang, Q. Wang, F. Gao, “Flying on point clouds with reinforcement learning” in 2025 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS) (IEEE, 2025), pp. 7231–7238.
题名译文：在点云上利用强化学习飞行

\[49\] R. Deits, R. Tedrake, “Computing large convex regions of obstacle-free space through semidefinite programming” in Algorithmic Foundations of Robotics XI: Selected Contributions of the Eleventh International Workshop on the Algorithmic Foundations of Robotics, H. L. Akin, N. M. Amato, Volkan Isler, A. F. Stappen, Eds., vol. 107 of Springer Tract in Advanced Robotics (Springer, 2015), pp. 109–124.
题名译文：通过半定规划计算无障碍空间的大凸区域

\[50\] Q. Wang, Z. Wang, M. Wang, J. Ji, Z. Han, T. Wu, R. Jin, Y. Gao, C. Xu, F. Gao, Fast iterative region inflation for computing large 2-D/3-D convex regions of obstacle-free space. IEEE Trans. Robot. 41, 3223–3243 (2025).
题名译文：用于计算无障碍空间大型二维/三维凸区域的快速迭代区域膨胀方法

\[51\] M. Bauza, A. Bronars, Y. Hou, I. Taylor, N. Chavan-Dafle, A. Rodriguez, SimPLE, a visuotactile method learned in simulation to precisely pick, localize, regrasp, and place objects. Sci. Robot. 9, eadi8808 (2024).
题名译文：SimPLE：一种在仿真中学习的视觉触觉方法，用于精确抓取、定位、重抓取与放置物体

\[52\] Y. Pan, C.-A. Cheng, K. Saigol, K. Lee, X. Yan, E. Theodorou, B. Boots, “Agile autonomous driving using end-to-end deep imitation learning” in Robotics: Science and Systems Proceedings (RSS), N. Amato, S. Srinivasa, N. Ayanian, S. Kuindersma, Eds. (RSS Foundation, 2017).
题名译文：基于端到端深度模仿学习的敏捷自动驾驶

\[53\] J. Luo, Z. Hu, C. Xu, Y. L. Tan, J. Berg, A. Sharma, S. Schaal, C. Finn, A. Gupta, S. Levine, “S A software suite for sample-efficient robotic reinforcement learning” in Proceedings of the 2024 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2024), pp. 16961–16969.
题名译文：S：一套用于样本高效机器人强化学习的软件套件

\[54\] J. Tan, T. Zhang, E. Coumans, A. Iscen, Y. Bai, D. Hafner, S. Bohez, V. Vanhoucke, Sim-to-real Learning agile locomotion for quadruped robots. arXiv:1804.10332 [cs.RO] (2018).
题名译文：仿真到现实：四足机器人的敏捷运动学习

\[55\] X. B. Peng, M. Andrychowicz, W. Zaremba, P. Abbeel, “Sim-to-real transfer of robotic control with dynamics randomization” in Proceedings of the 2018 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2018), pp. 3803–3810.
题名译文：基于动力学随机化的机器人控制仿真到现实迁移

\[56\] C. R. Qi, H. Su, K. Mo, L. J. Guibas, “Pointnet: Deep learning on point sets for 3D classification and segmentation” in Proceedings of the IEEE Conference on Computer Vision and Pattern Recognition (CVPR) (IEEE, 2017), pp. 652–660.
题名译文：PointNet：面向点集的深度学习用于三维分类与分割

\[57\] H. Xiong, R. Mendonca, K. Shaw, D. Pathak, Adaptive mobile manipulation for articulated objects in the open world. arXiv:2401.14403 [cs.RO] (2024).
题名译文：开放世界中面向关节物体的自适应移动操作

\[58\] M. Liu, Z. Chen, X. Cheng, Y. Ji, R.-Z. Qiu, R. Yang, X. Wang, Visual whole-body control for legged loco-manipulation. arXiv:2403.16967 [cs.RO] (2024).
题名译文：面向足式移动操作机器人的视觉全身控制

\[59\] T. Lee, J. Kwon, P. M. Wensing, F. C. Park, Robot model identification and learning: A modern perspective. Annu. Rev. Control Robot. Auton. Syst. 7, 311–334 (2024). Correction (17 June 2026): In the Funding section, the first grant number was incorrectly listed as "62322314."
题名译文：机器人模型辨识与学习：现代视角

\[60\] B. Nisar, P. Foehn, D. Falanga, D. Scaramuzza, VIMO: Simultaneous visual inertial model-based odometry and force estimation. IEEE Robot. Autom. Lett. 4, 2785–2792 (2019).
题名译文：VIMO：基于模型的视觉惯性里程计与力估计同步方法

\[61\] Z. Ding, T. Yang, K. Zhang, C. Xu, F. Gao, “Vid-fusion: Robust visual-inertial-dynamics odometry for accurate external force estimation” in Proceedings of the 2021 IEEE International Conference on Robotics and Automation (ICRA) (IEEE, 2021), pp. 14469–14475.
题名译文：Vid-Fusion：面向精确外力估计的鲁棒视觉-惯性-动力学里程计

\[62\] Y. Song, S. Naji, E. Kaufmann, A. Loquercio, D. Scaramuzza, “Flightmare: A flexible quadrotor simulator” in Proceedings of the Conference on Robot Learning (CoRL), A. Faust, D. Hsu, G. Neumann, Eds., vol. 164 of Proceedings of Machine Learning Research (PMLR, 2021), pp. 1147–1157.
题名译文：Flightmare：一款灵活的四旋翼仿真器

\[63\] E. Kaufmann, L. Bauersfeld, D. Scaramuzza, “A benchmark comparison of learned control policies for agile quadrotor flight” in Proceedings of the 2022 International Conference on Robotics and Automation (ICRA) (IEEE, 2022), pp. 10504–10510.
题名译文：敏捷四旋翼飞行的学习型控制策略基准比较

\[64\] Blender, version 3.6 (2023); www.blender.org.
题名译文：Blender 三维建模软件

\[65\] A. Howard, M. Sandler, B. Chen, W. Wang, L.-C. Chen, M. Tan, G. Chu, V. Vasudevan, Y. Zhu, R. Pang, H. Adam, Q. Le, “Searching for mobilenetv3” in Proceedings of the IEEE/CVF International Conference on Computer Vision (ICCV) (IEEE, 2019), pp. 1314–1324.
题名译文：搜索 MobileNetV3

\[66\] L.-C. Chen, Y. Zhu, G. Papandreou, F. Schroff, H. Adam, “Encoder-decoder with atrous separable convolution for semantic image segmentation” in Proceedings of the European Conference on Computer Vision (ECCV) (Springer, 2018), pp. 801–818.
题名译文：用于语义图像分割的带空洞可分离卷积的编码器-解码器结构

\[67\] Z. Wang, X. Zhou, C. Xu, F. Gao, Geometrically constrained trajectory optimization for multicopters. arXiv:2103.00190 [cs.RO] (2021).
题名译文：多旋翼飞行器的几何约束轨迹优化

\[68\] S. Lynen, M. W. Achtelik, S. Weiss, M. Chli, R. Siegwart, “A robust and modular multi-sensor fusion approach applied to MAV navigation” in Proceedings of the 2013 IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS) (IEEE, 2013), pp. 3923–3929.
题名译文：一种应用于微型飞行器导航的鲁棒模块化多传感器融合方法

\[69\] W. Wan, H. Geng, Y. Liu, Z. Shan, Y. Yang, L. Yi, H. Wang, “Unidexgrasp++: Improving dexterous grasping policy learning via geometry-aware curriculum and iterative generalist-specialist learning” in Proceedings of the IEEE/CVF International Conference on Computer Vision (ICCV) (IEEE, 2023), pp. 3891–3902.
题名译文：UniDexGrasp++：通过几何感知课程学习与迭代式通才-专才学习改进灵巧抓取策略学习

\[70\] L. Engstrom, A. Ilyas, S. Santurkar, D. Tsipras, F. Janoos, L. Rudolph, A. Madry, Implementation matters in deep policy gradients: A case study on PPO and TRPO. arXiv:2005.12729 [cs.LG] (2020).
题名译文：实现细节在深度策略梯度中的作用：PPO 与 TRPO 的案例研究

<h2 id="acknowledgments">致谢</h2>

**致谢：** 感谢 W. Kong、J. Zhang、R. Jin 和 Y. Gao 提供宝贵的摄影和摄像服务，并就如何改进图像和多媒体内容提出建议。感谢 Y. Zhong、M. Wang 和 D. Xue 校对本文。感谢 Y. Chen 和 G. Zhao 为代码库作出贡献。感谢 Z. Hou 和 M. Tian 在回复审稿意见期间对回复信提出关键建议。特别感谢 K. Chen 协助开发分割模型，并感谢 Y. Xie 提供轨迹生成代码库，我们以该代码库为基础实现了 Falanga 系统。感谢为飞行机器人领域打下基础的研究人员，特别是机器人与感知研究组的成员，他们在数据驱动的无人机控制方面开展了开创性工作；也感谢 Z. Wang，他开发的具有代表性的狭窄开口穿越演示给了我们启发。没有这些人的帮助，就不会有这项研究。感谢我们的实验室，让我们得以在这里学习机器人技术并开展研究。最后，向编辑和审稿人致以敬意，感谢他们提出公允的意见，并为提高论文质量付出大量努力。

**经费资助：** 本项目获得中国国家自然科学基金资助（项目编号：62322314 和 62203256）。

**作者贡献：** T. W. 构想项目，提出核心思路，确定项目范围，开发训练和部署代码，开展实验并撰写稿件。G. X. 实现系统，开发部署代码，改进训练算法，制作多媒体材料，开展数百次实验并修订稿件。Z. W. 设计硬件平台，参与系统实现并协助开展实验。J. L. 制作多媒体材料。T. C. 协助制作图像。Y. W. 和 Z. H. 修订稿件。F. G. 提供重要的写作指导和实验设计建议，并提供经费支持。

**利益冲突：** 作者声明不存在任何利益冲突。

**数据、代码与材料的可获取性：** 评估论文结论所需的全部数据均载于论文正文或补充材料中。本研究未产生新的材料。用于评估本文结论的数据和代码已存入 [Zenodo](https://zenodo.org/records/20046846)。

投稿：2025 年 7 月 29 日；重新投稿：2026 年 3 月 25 日；接受：2026 年 5 月 12 日；发表：2026 年 6 月 10 日。DOI：10.1126/scirobotics.aeb0180。

<h2 id="correction">勘误</h2>

**勘误（2026 年 6 月 17 日）：** “经费资助”一节中的第一项项目编号原误写为“6232231”，现已更正为“62322314”。
