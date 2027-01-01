# 燕小北桌宠：第一次安装，从这里开始

燕小北是个人制作的非官方桌宠。[0.3.3 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 提供 Windows EXE、Mac 应用、Linux 桌面包、兼容脚本和原生素材。

解压脚本、源码或原生素材包后，双击根目录的 START-HERE.html 可离线阅读本指南。VERSION.txt 记录共享脚本版本。想先看看安装向导、任务面板和诊断窗口，请打开[界面图解](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/v0.3.3/docs/PREVIEW.md#language)。

## 第一步：只选一个适合你的包

Windows EXE、Windows 脚本版、macOS 和 Linux 增强版提供双语菜单。原生素材包没有独立菜单。右键角色，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文。切换立即生效并记住选择，保留位置、面板和当前任务。会话标题、只有一种语言的发布原文和系统返回的消息会保留原文。

Windows 10 / 11 的 Intel 或 AMD 电脑选 x64。Windows 11 ARM64 选文件名中带 win-arm64 的 Setup 或 ZIP。安装、更新和卸载在 x64 上需要 .NET Framework 4.8，在 ARM64 上需要 4.8.1。原有 x64 版检查更新时仍会选择 x64。若要在 Windows 11 ARM64 上改用原生版，请退出桌宠并手动运行 ARM64 Setup，保留个人设置。

- Windows x64 可在 A1 选择安装版或便携版，两者都自带 Node.js。想用脚本版，请下载 bjut-yanxiaobei-windows.zip，按 A 部分运行。
- 只想给 Codex 自带桌宠换成燕小北，不要额外额度面板：下载 bjut-yanxiaobei-native.zip。Windows / 兼容的 Mac 宿主使用同一份素材。
- Mac 用户按 C1 选择适合自己芯片的 DMG 或应用 ZIP。想从源码构建，请下载 bjut-yanxiaobei-macos.zip，按 C2 从源码构建。
- 想改代码时，下载 bjut-yanxiaobei-codex-pet.zip。
- Windows 0.2.6 和 0.2.7 的用户请点“暂时忽略”，不要点“立即更新”。升级到正式版请下载[旧版离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip)，按第四步修复。新安装不需要这个包。

这些包互不依赖。不要把旧的 CodexQuotaPet.zip、YanXiaoBeiPrivatePet.zip 当成最新版，也不要混合不同版本中的文件。

打开 [GitHub 发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases)，从对应版本的 Assets（附件）中选择文件。首次安装优先选 Windows Setup 或 Mac DMG。绿色 Code 按钮里的 Download ZIP 下载的是仓库源码。

## 第二步：解压，不要直接在压缩包里运行

如果拿到的是 Windows 安装程序或 Mac 磁盘映像，请直接看 A1 或 C1。以下步骤适用于 ZIP 压缩包。

- Windows：在“下载”文件夹找到 ZIP → 右键 → 全部解压 / 提取全部 → 选择你长期保留的位置 → 提取。进入新出现的普通文件夹；地址栏里不应仍有 .zip。
- Mac：在“访达”的“下载”里双击 ZIP，进入解压出的文件夹。建议移到“文稿”等长期保留的位置。
- 不要只拖出 Start.vbs、Start.command 或一张图片。必须保留整个文件夹和子文件夹。

脚本、源码或原生素材 ZIP 打开后应能看到 START-HERE.html、VERSION.txt、README.md，以及与你选择的版本对应的 windows-companion、macos-companion 或 codex-native 文件夹。若多套一层同名外壳，继续进入直到看到这些文件。

下面按你选择的版本阅读即可，其他部分可以跳过。

## A. Windows 增强版：日常只需要双击

### A1. 先确认 Codex 能用

打开你电脑上的 Codex，登录自己的账号，确认能正常发消息、完成任务。没有安装 Codex 时先通过其官方渠道安装；燕小北不附带 Codex，也不提供账号。不要把密码、API Key 或 auth.json 发给桌宠作者。

### 安装 Windows EXE

Windows 11 ARM64 请选择 [ARM64 Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) 或 [ARM64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip)。Windows x64 请选择 [Setup 安装包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) 或 [便携版 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip)。程序尚未签名，请先确认来源，并对照 [SHA256 校验清单](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) 核对下载文件。安装、更新和卸载需要 .NET Framework 4.8。

已在使用 EXE 的用户可以右键选择“检查更新”，若有更高的兼容版本，请确认目标后点“立即更新”。便携版更新后仍可免安装使用。

1. 正在使用脚本版或 beta 版时，请右键关闭旧桌宠，无需退出 Codex 或清除设置。脚本版原地升级只更新脚本。切换为 EXE 需要手动运行安装程序或打开便携版。想让安装版跟随 Codex 启动，请在向导中勾选“由安装版跟随 Codex 启动”。
2. 以 x64 为例。双击 YanXiaoBei-0.3.3-win-x64-Setup.exe，核对跟随和快捷方式选项后安装。希望免安装时，将 YanXiaoBei-0.3.3-win-x64.zip 完整解压到独立目录，双击 YanXiaoBei.exe。两种方式任选一种。
3. 启动后核对位置、面板开关和跟随选择。已有设置会自动沿用。接下来直接看第三步，跳过下面的脚本版操作。

从 rc.3 起，试用其他 EXE 时会保留原来有效的跟随入口。若要切换，0.3.2 起可右键目标 EXE 桌宠，选择“切换到当前副本跟随”。该项只在检测到其他有效跟随入口时显示。脚本版和旧版仍可先关闭跟随，等待至少 3 秒再开启。

从 0.3.1 起，建议通过 Setup 更换安装位置。点“浏览”选择本机固定盘上的独立空文件夹，或填入新目录的绝对路径（最长 172 个字符）。如果只选了 D 盘或输入 `D:\`，安装位置会自动变成 `D:\BJUT-YanXiaoBei`。选好具体文件夹后，向导会直接使用这个文件夹。确认跟随选项后，原设置会保留，其他文件留在原处。0.3.0 安装版只能从原位置用新版 Setup 迁移。

- 手动移动 0.3.1 及以上安装版时，先取消“跟随 Codex 启动”，等待至少 3 秒再退出桌宠，移动整个目录，包括 .yanxiaobei-install 和 Uninstall.exe。双击新位置的 YanXiaoBei.exe 后按需恢复跟随，无需重装。两份并存时不会自动接管。
- 确认原安装目录或标记确实丢失时，可在新版 Setup 中选空目录并确认重新安装。原处剩余文件不会自动清理。重建安装登记后，找回的旧副本也无法接管新安装。

### A2. 脚本版安装一次 Node.js（已有合适版本可跳过）

Node.js 是桌宠连接数据时需要的运行环境，不是另一个账号，也不需要付费注册。

1. 打开 [Node.js 官方下载页](https://nodejs.org/en/download)。选择 LTS（长期支持）版本，推荐 24 LTS；本项目 Windows 最低要求 22。
2. 系统选择 Windows，下载 Installer / 安装程序（.msi），不要选源码、Docker 或独立二进制 ZIP。
3. 大多数 Intel / AMD 电脑选 x64。若不确定，打开 Windows 设置 → 系统 → 关于，看“系统类型”；明确写 ARM 的机器选对应 ARM64 安装包。这里选择的是 Node.js 的架构。使用 EXE 无需这一步。
4. 双击下载的 .msi，阅读安装提示，使用默认设置安装；保留 Add to PATH 选项。若出现额外的原生模块构建工具选项，本项目不需要勾选。不要因为桌宠去关闭杀毒软件。
5. 安装完成后关闭安装器。如果首次启动仍说找不到 Node，重新登录 Windows 后再试。

想确认是否装好：按 Win + R，输入 cmd，回车；在打开的窗口输入下面这一行并回车：

```text
node --version
```

出现 v22.x.x、v24.x.x 或更高的版本号表示能找到 Node。若提示“不是内部或外部命令”，重新检查安装与 PATH，不用修改任何桌宠代码。检查后这个 CMD 窗口可以关掉。

### A3. 启动 Windows 脚本版

1. 若已经有旧燕小北，先右键关闭旧桌宠；如果旧版开了跟随启动，也先在旧版关闭它。第一次使用的人跳过此步。
2. 打开解压目录中的 windows-companion 文件夹。
3. 双击 Start.vbs，只点一次，给首次连接一点时间。
4. 燕小北出现、额度气泡开始显示数字，就是启动成功。没有任务时显示空闲是正常的。
5. 新安装首次启动会默认开启“跟随 Codex 启动”；不想下次自动出现，右键燕小北取消勾选即可。右键“使用说明”能重新打开这份离线指南。

展开“任务活动”后，每一行会标出 `Codex`，表示本机检测到的 Codex 任务。普通 ChatGPT 聊天不会出现在这里。只有正在执行或刚完成的近期 Codex 活动会出现，它不是全部历史会话列表。

若 Windows 隐藏扩展名，你可能只看到 Start：先在资源管理器“查看 / 显示”中勾选“文件扩展名”，确认是 Start.vbs。不要双击 .ps1、.js、.xaml 文件，也不要把它们拖进 Codex。

正常 Start.vbs 不会留下 CMD / PowerShell 窗口。脚本版需要保留整个解压目录。

### A4. 下次怎样打开？

以后直接回到这个文件夹，双击 Start.vbs，不用重装 Node。也可以右键 Start.vbs → 显示更多选项（如果有）→ 发送到 → 桌面快捷方式。这里只创建快捷方式，不要把 Start.vbs 单独移动到桌面。

想只留一只燕小北：在 Codex 里隐藏原生桌宠，保留独立增强版即可；不需要卸载 Codex。

### A5. 没反应或连接失败怎么办？

- 完全没出现：检查是否在 ZIP 中运行、Node 是否装好、旧桌宠是否还在。单实例保护会阻止再开第二只。
- 双击 Start.vbs 打开了编辑器：不要更改脚本内容。尝试“打开方式”中的 Microsoft Windows Based Script Host；没有该选项或公司电脑禁止脚本时，不要解除安全限制，联系管理员或使用详细安装指南中的手动入口。
- 仍然打不开：双击同目录 Start-Debug.cmd，它会故意保留错误窗口。把错误文字脱敏后反馈，不要上传账号文件。调试结束按窗口提示退出，日常仍用 Start.vbs。
- 燕小北出现但额度一直未知：先确认 Codex 登录和订阅，再右键刷新。不同客户端安装位置可能需要配置 CLI 路径，见详细指南；不是所有账号模式都提供订阅额度。
- Windows 弹出安全拦截：先核对来源和文件，不要选择关闭全局保护来“解决”。

## B. 原生素材版：复制文件夹，不安装运行环境

此版本只改变 Codex 自带桌宠的外观，不额外添加五小时、每周额度气泡。不需要 Node.js、npm 或 PowerShell。

### B1. Windows 手动安装

1. 在解压目录打开 codex-native，找到名为 bjut-yanxiaobei 的文件夹。里面应有 pet.json 和 spritesheet.webp 两个文件。
2. 复制整个 bjut-yanxiaobei 文件夹，不是只复制其中一张图片。
3. 按 Win + R，粘贴下面的路径，回车：

```text
%USERPROFILE%\.codex
```

4. 在打开的位置寻找 pets 文件夹；没有就新建文件夹并命名为 pets，再打开它。
5. 把刚复制的 bjut-yanxiaobei 粘贴进 pets。如果已有同名目录，先取消替换并备份旧目录，不要直接覆盖。
6. 回到 Codex，在支持此功能的版本中打开设置 → Pets / 桌宠 → Refresh / 刷新，选择 BJUT 燕小北，然后显示桌宠。菜单可能随客户端版本不同而变化。

如果第 3 步提示目录不存在，先确认你确实已运行并登录 Codex。只有明确设置过 CODEX_HOME 的用户才改用该自定义目录，不要随意猜路径。

### B2. Mac 手动安装

1. 找到解压目录下 codex-native 中的 bjut-yanxiaobei 文件夹，复制整个文件夹。
2. 在“访达”按 Command + Shift + G，输入下面的路径并回车：

```text
~/.codex
```

3. 打开或创建 pets 文件夹，将 bjut-yanxiaobei 粘贴进去。同名旧目录先备份。
4. 回到支持 v2 自定义桌宠的 Codex 宿主，刷新宠物列表并选择 BJUT 燕小北。

Mac 原生宿主未在本次发布中实测。如果客户端没有 Pets / 桌宠功能，仅复制文件不会给它增加这个功能。不要尝试修改客户端程序。

最终应是 pets → bjut-yanxiaobei → pet.json 和 spritesheet.webp，不能多套一层 bjut-yanxiaobei。素材里的 spriteVersionNumber: 2 是图片格式编号，不是软件仍停在“第 2 版”。

## C. Mac 增强版安装

使用应用版 DMG 或应用 ZIP 时，完成 C1 后即可跳过源码构建。

### C1. 确认系统与芯片，选择安装方式

燕小北需要 macOS 13+。宿主的版本要求请单独核对。[ChatGPT 桌面版](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app)目前要求 macOS 14+。[OpenAI 公告](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)列出的 Intel Mac 桌面版及 Codex CLI 支持截止日期为 2027 年 1 月 15 日。没有兼容桌面应用时，可用“选择 Codex CLI…”指定本机可用且已登录的程序。跟随桌面应用和跳转会话仍取决于客户端及其协议支持。

点屏幕左上角苹果菜单 → 关于本机。需要 macOS 13 或更新版本。Apple M 系列芯片选 arm64，Intel 处理器选 x64。先安装并登录 Codex。

- Apple M 系列选 [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg)，Intel 选 [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg)。也可在发布页下载同架构的应用 ZIP，解压后复制完整应用。应用自带运行环境。正式版源码 ZIP 请看 C2。
- 已安装 0.3.0、0.3.1、0.3.2、rc.1、rc.2、rc.3 或 beta.4 时，右键选择“检查更新”，确认目标为 0.3.3 后点“立即更新”。
- 若需要手动升级，先关闭旧桌宠，保留旧应用和个人设置。双击新 DMG 内的应用，核对原安装位置和版本，选择“升级并启动”。如果两个应用程序目录都有桌宠或同名应用不匹配，请先备份并核实，避免直接覆盖。
- 首次安装时，双击 DMG，将完整的 BJUT YanXiaoBei.app 拖到 /Applications 或个人目录 ~/Applications。也可以在映像内双击应用，按提示复制到个人目录。启动安装好的应用后，请检查位置、面板和登录项，再推出磁盘映像。
- 从 0.3.1 起，还可打开映像或解压目录中的应用，点“选择文件夹…”指定本机可写目录。需要移动时，先退出桌宠，用访达移动整个应用，再从新位置打开。跨卷迁移时核实原位置已没有旧副本，再确认“使用当前位置”。移动后请核对登录项。
- 若旧应用是自行构建的 0.2.12 稳定版，请先关闭旧登录项并退出桌宠，将旧应用移到两个应用程序目录之外备份，再按首次安装方式操作。保留设置目录。
- 默认使用本地临时签名，Apple 开发者签名、公证与登录项实机验收待完成。遇到系统拦截请先核实来源，不要绕过 Gatekeeper。

### C2. 从源码构建时，先安装 Node.js

打开 [Node.js 官方下载页](https://nodejs.org/en/download)，选择 LTS，推荐 24 LTS；Mac 构建最低要求 22.12。系统选 macOS，下载 Installer（.pkg）并按安装向导安装。不要选源码包、Docker 或不明第三方安装脚本。

先正常安装并登录 Codex，确保它能工作。下载并完整解压 bjut-yanxiaobei-macos.zip。

### C3. 打开终端并进入正确文件夹

1. 按 Command + 空格，输入“终端”或 Terminal，回车。终端是系统自带工具。
2. 在终端输入 cd，再按一次空格，暂时不要回车。
3. 从访达把解压目录中的 macos-companion 文件夹拖到终端窗口里。系统会自动填路径，不用你输入用户名。
4. 按回车。接下来所有命令都在这个终端继续执行。

只复制下面代码框中的命令，不要复制代码框标题。每次粘贴一行、按回车、等它结束并重新出现可以输入的提示符，再执行下一行。

```sh
node --version
```

应出现不低于 v22.12.0 的版本号。若 command not found，先完成 Node 安装并重新打开终端，不要继续后面的步骤。

```sh
npm ci
```

这一步会联网下载依赖，可能需要几分钟。出现 warn 不一定代表失败；出现 npm error、下载错误或命令失败时先停下，保留脱敏错误文字，不要继续打包。

```sh
npm run prepare-assets
```

应提示 Prepared/validated ... resources。

```sh
npm test
```

应看到测试通过，fail 为 0。测试失败时先排错，不要继续。

### C4. 生成应用，只选一条

如果是 Apple M 系列，复制这一条：

```sh
npm run pack:arm64
```

如果是 Intel，复制这一条：

```sh
npm run pack:x64
```

不要两条都执行。等待命令成功结束，再在访达打开 macos-companion → dist，继续进入对应的子文件夹，找到 BJUT YanXiaoBei.app。Finder 隐藏扩展名时可能只显示 BJUT YanXiaoBei，类型应为应用程序。

### C5. 放好应用，以后双击即可

1. 复制整个 BJUT YanXiaoBei.app，不要右键“显示包内容”后只复制里面的文件。
2. 在访达按 Command + Shift + H 回到个人主文件夹，打开 Applications / 应用程序。没有可新建名为 Applications 的文件夹。
3. 粘贴应用，双击启动。出现桌宠或菜单栏图标后，可以关闭构建用的终端。
4. 以后直接双击这里的应用，不用再次执行 npm，不依赖系统 Node。源码文件夹可先保留，便于更新和排错。

系统若阻止打开，请先核验来源和构建结果。不要关闭 Gatekeeper 或复制所谓“强制解锁”命令。

### C6. 首次连接失败

右键桌宠，或点菜单栏图标 → 选择 Codex 应用…，选你真实安装的 Codex.app 或 ChatGPT.app。仍连不上时需要可用的 Codex CLI：CLI 是 Codex 的命令行程序，不是 API Key。不会配置它的用户先停止并反馈，不要随机下载脚本或把 .app 文件夹当成 CLI。详细路径操作见 Mac 专用指南。

npm start 只是开发调试入口，会依附终端；日常不要用它代替构建好的 .app。Start.command 是装好依赖后的后台源码入口，不是自动安装器，详细说明见 Mac 专用指南。

## D. Linux 桌面

解压后运行 `./yanxiaobei`，或安装到个人目录。完整仓库可用 `python3 scripts/Build-Linux.py --arch x64 --out <新目录>` 构建，ARM64 请将 x64 替换为 arm64。文件名为 bjut-yanxiaobei-linux-版本号-架构.tar.gz，校验文件在原名后加 .sha256。

下载 [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz)（[校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256)） 或 [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz)（[校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256)）。安装与便携运行共用同一个包。

目标系统为 Ubuntu 22.04、24.04 和 Debian，架构为 x64、ARM64。需要 Python 3、X11 或 XWayland 图形会话、允许用户命名空间的 Electron 沙箱环境及能正常登录的 Codex CLI。无图形界面的服务器不能显示桌宠。不要为了启动桌宠关闭沙箱。

[ChatGPT Linux 桌面版支持列表](https://learn.chatgpt.com/docs/linux/linux-app)包含 Ubuntu 24.04、Debian 13 等。Ubuntu 22.04 或没有兼容桌面客户端时可使用已登录的 CLI。在终端运行 `uname -m`，x86_64 选 x64，aarch64 选 arm64。

- 对照同一构建的 .sha256 校验 .tar.gz，完整解压到新目录。打开该目录下的终端，便携运行用 `./yanxiaobei`，安装到当前用户目录用 `./install.sh --lang zh-CN`，英文用 `./install.sh --lang en`。
- 在右键或托盘菜单中选择“选择 Codex CLI…”指定路径。安装版可勾选“登录时启动”。“跟随 Codex 显示”会观察桌面客户端或独立 CLI 进程。双击打开和跳转到具体会话需要桌面客户端支持。
- 右键“检查更新”，有新版时点“前往更新”打开发布页。先退出桌宠，校验同架构新包，解压到新目录，再运行 `./install.sh`。便携版改从新目录启动。
- 退出后运行 `~/.local/share/BJUT-YanXiaoBei/uninstall.sh` 卸载安装版。保留 `$XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json`，默认在 `~/.config/BJUT-YanXiaoBei/linux.json`。便携版只需移除自己解压的目录。

## 第三步：日常怎么用？

- 拖动角色或面板标题区：移动桌宠，限制在屏幕工作区。
- 双击角色：打开或激活 Codex，不主动新建任务或导航到首页。
- 点“任务 / 进行 / 等待 / 完成”右侧的小三角可展开或收起任务列表。Mac 也可以直接点摘要行。
- 点击具体任务：跳转到该任务，需本机 Codex 支持并能访问它。
- 气泡右上角 ×：只隐藏额度气泡，不是退出桌宠。
- 右键：分别显示/隐藏额度气泡、任务队列，刷新，清除提醒，关闭桌宠。Mac 也可用菜单栏图标找回。
- 不想看气泡：右键隐藏它；不是删文件。
- 不想开两只：在 Codex 内隐藏原生桌宠即可。
- 5H 显示五小时额度，7D 显示每周额度。0.2.10 起，Pro 用户看到“∞ 无 5H 限制”时，用量仍计入周额度，剩余比例和重置时间请看 7D。-- 表示暂无可用数据。
- “重置 ×N”：只是可用次数，不能点击购买或兑换。-- 表示未知，不等于 0。
- 任务列表是观察到的近期活动，不是全部历史任务。需要确认、出错、完成提醒的优先级高于思考；有疑问先展开列表。
- 删除或归档会话后，桌宠会在确认变化后移除对应任务。只关闭聊天窗口或切换会话不会清除仍在运行的任务。
- 任务或额度不更新时，右键选择“运行诊断”，查看提示并按需点“重新检测”。需要反馈时可以点“复制诊断报告”。报告不会自动发送。

## 第四步：自动启动、更新与卸载

使用 Windows 脚本独立包可以原目录更新。从 Git 仓库或完整多平台源码目录运行时，0.2.9 起会打开发布页。请通过 Git 更新源码，或单独解压 Windows 包，避免覆盖源码和共享文档。

只下载和解压不会自动运行。Windows 新安装第一次启动后默认开启“跟随 Codex 启动”，之后登录 Windows 时观察 Codex 桌面客户端；右键取消勾选即可关闭，再勾选可以重新开启。无论该开关是否开启，Codex 完全退出后桌宠都会在约 1 秒内自行关闭。已有本地设置者的关闭选择不会被覆盖。Mac 新安装默认开启“跟随 Codex 显示”；打包的 .app 首次运行还会尝试启用登录项，但源码运行不会设置登录项。登录项是否生效请在系统设置中检查。

从 0.3.2 起，右键角色可隐藏任务标题并缩放桌宠。Windows EXE 在“显示与提醒”中设置，Windows 脚本版在“显示设置”中设置，Mac 在菜单中设置。Windows EXE 和 Mac 可主动打开“系统完成通知”。如果只有任务列表提示重试，额度仍在刷新，可以先等桌宠自动恢复。如果任务或额度长时间不动，Windows 选择“重新连接数据服务”，Mac 选择“重新连接数据桥”。

Windows 和 Mac 增强版启动时检查 GitHub Release，可右键选择“检查更新”。“暂时忽略”只影响本次运行，“忽略此版本”会一直保持到出现更高版本。候选版只接收更高的候选版或正式版，正式版只接收正式版。测试用的分支提交不会自动推送给用户。从 0.3.1 起，查询最新正式版超过 2.5 秒时会提前发起备用查询。

Windows EXE 和安装好的 Mac 应用发现新版后，点“立即更新”才开始下载，下载期间可取消。Windows EXE 使用新版 Setup 和 SHA256SUMS.txt，Mac 使用匹配芯片的 DMG 和同名 .dmg.sha256。校验通过后原地替换并重启，保留设置。替换或启动失败会尝试回滚。Mac 源码运行和 0.2.12 应用只会打开发布页。

### Windows 旧版怎么升到 0.3.3？

Windows EXE 0.3.0、0.3.1、0.3.2、rc.1、rc.2、rc.3 及 beta.3 可先右键“检查更新”，核实目标为 0.3.3 再点“立即更新”。beta.1、beta.2 或需要手动升级时，请右键关闭桌宠，运行新版 Setup 或解压便携包到新目录。请保留原来的设置。

使用 Windows 脚本独立包时，先看原安装目录里的 VERSION.txt。0.2.8 至 0.2.12、0.3.0、0.3.1、0.3.2 用户可以右键“检查更新”并点“立即更新”，或双击根目录 Update.vbs。更新完成后请确认 VERSION.txt 为 0.3.3。脚本版更新后仍使用 Start.vbs，改用 EXE 需手动运行 Setup。从 0.2.11 起，桌宠会等到新版下载完并通过校验后才退出。

从 0.2.12 发起更新时，窗口会提示下载、校验、安装和启动进度。如果下载中断后提示选择 ZIP，可以选同一版本的 bjut-yanxiaobei-windows.zip。若提示未确认启动，先保留提示中的备份，打开 Codex，再双击 windows-companion/Start.vbs。

如果是 0.2.6 或 0.2.7，请不要点“立即更新”。旧更新器可能会遇到“目录正在使用”或“找不到 Get-FileHash”。请按以下步骤操作。

- 在旧版提示中点“暂时忽略”。下载[旧版离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip)，完整解压到旧安装目录之外的新文件夹。保留里面的 ZIP，不用再次解压。
- 右键关闭旧桌宠，保留 Codex 运行。若自行修改过同名程序或文档，请先备份。双击 `Repair.cmd`，选择包含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧版根目录。
- 核对路径和版本后点“是”。无需退出 Codex，个人设置会保留。成功后仍从原来的位置启动。

如果修复工具无法识别旧目录，保留旧目录，将修复包内的 bjut-yanxiaobei-windows.zip 完整解压到另一个新文件夹。若旧桌宠仍能运行，先关闭它的“跟随 Codex 启动”并退出，再双击新目录的 windows-companion/Start.vbs。需要跟随时在新版重新开启。

如果关闭新桌宠后，重开 Codex 又出现旧版，通常是旧观察器或旧快捷方式仍在。仅更新 ZIP 或从新版菜单关闭自启动，不一定能停掉旧私人版观察器；请先按旧版说明关闭它。没有把握时反馈作者，不要结束所有 Node / PowerShell 进程。

卸载 Windows EXE 安装版时，关闭桌宠，在“设置 → 应用 → 已安装的应用”中搜索燕小北并选择卸载。默认保留位置和面板等个人设置。移走便携版前，若它正在跟随，请先取消跟随，等待至少 3 秒再关闭桌宠。

从 0.3.1 起，卸载只移除当前安装版及其快捷方式，关闭该安装版的跟随启动。已经切换到其他副本的跟随入口保持不变。卸载不会自动启动旧桌宠。如需切回，请手动打开原脚本版的 `windows-companion/Start.vbs` 或便携版的 `YanXiaoBei.exe`，按需右键开启跟随。

卸载 Windows 脚本版时，双击解压根目录的 `Uninstall.vbs`。为避免误触，Windows 脚本版右键菜单不提供卸载入口。弹窗可选择保留设置与缓存，或全部清除；两种模式都会删除核心文件和跟随启动项。

卸载已安装的新版 Mac 应用时，右键选择“卸载燕小北…”。确认后会关闭登录项并把当前安装的应用移入废纸篓。默认保留设置。另行确认清除数据时，只移除已知偏好、设置备份和缓存，保留未知文件。切回旧版后请重新核对登录项。自行构建的 0.2.12 应用没有此菜单，请先关闭登录项并退出桌宠，再在访达中移走应用。

清理 Mac 源码包时，先退出桌宠，再双击解压目录里的 `Uninstall.command`。它不会卸载已复制的应用。两者共用设置，继续使用应用时请选保留设置。

原生版先换宠物，再运行 `scripts/Uninstall-CodexPet.ps1 -Confirm:$false`（可加 `-RemoveBackups`）。都不需要删除整个 .codex 或 Codex 账号和任务。

运行发布包中的卸载脚本前请先退出桌宠。混合包中的其他平台目录、共享文档和根目录个人文件会保留；Git 源码仓库不使用这些发布包卸载入口。Windows 文件占用会明确报错并保留设置，关闭占用程序后可重试；被占用的空目录可能暂留。

## 去哪里看更详细的说明？

- Windows、原生版：docs/INSTALL.md。
- Mac、路径和签名注意：docs/MACOS.md。
- 常见问题：docs/FAQ.md。
- 维护与测试方法：docs/ARCHITECTURE.md 的“测试与预览”部分。
- 数据隐私：docs/PRIVACY.md。

反馈问题时只提供电脑系统、芯片、Codex 版本、做了哪一步和脱敏错误。不要上传 auth.json、原始日志、会话记录、真实任务缓存或合同原件。

## English

[Project overview](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/v0.3.3/docs/README.en.md) · [Language menu](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/v0.3.3/docs/README.en.md#switch-languages) · [简体中文](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/v0.3.3/docs/BEGINNER.md)

YanXiaoBei is an independent desktop pet. The enhanced app shows Codex activity and quota from the signed-in user on this computer. The native pet is artwork for compatible Codex clients and has no separate dashboard.

### Before you download

Use the [official project releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases). Choose an asset listed for your operating system and processor. Verify it against the checksums from the same release. A checksum detects changes to the file but does not identify the publisher. Keep system security protections on.

YanXiaoBei supports Simplified Chinese and English on Windows (EXE and scripts), macOS and Linux. Right-click the pet, open 语言 / Language and choose English or 简体中文. The change is immediate and saved for the next launch. Your tasks, open panels and position stay the same. This setting does not translate your session titles, third-party errors or release notes supplied in only one language. This menu is available in the enhanced editions from v0.3.3 onward.

### Windows

Use x64 on Windows 10 or 11 with an Intel or AMD processor. For Windows 11 on Arm choose the ARM64 package. Setup, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. Open the signed-in Codex desktop client and close any existing pet first.

- For an installed copy, open Setup.exe. Use the language button, pick a separate writable folder on a local fixed drive and choose whether to start with Codex. Selecting a drive root adds BJUT-YanXiaoBei. Setup can move the registered installation later.
- For a portable copy, extract the full ZIP into its own folder, keep the runtime directory and open YanXiaoBei.exe. Keep it separate from installed copies. Opening another copy alone does not transfer startup ownership. To switch, disable Start with Codex, wait three seconds and enable it in the preferred copy.
- For the Windows script ZIP, install Node.js 22 or later, extract everything and open windows-companion/Start.vbs. This edition remains a script after an in-place update. To switch to EXE, close the pet and run Setup without clearing personal data.
- Use Check for updates. Installed and portable copies keep their format and CPU architecture. Windows script versions 0.2.6 and 0.2.7 must select 暂时忽略 (Not now). Do not click 立即更新 (Update now). Extract the matching repair tool outside the old folder. Keep the inner ZIP intact, close the pet and run Repair.cmd. To use English, run `Repair.cmd en`. Select the old folder containing VERSION.txt, Update.vbs and Uninstall.vbs, confirm the path and check VERSION.txt afterwards.
- To remove an installed copy, close the pet and use Settings → Apps → Installed apps → YanXiaoBei or Uninstall.exe. Keep settings if another copy needs them. To remove the script package, run Uninstall.vbs. Before removing a portable copy, disable its startup option, wait three seconds, close it and delete only its own folder.

### macOS

The pet targets macOS 13 or later. Check About This Mac and choose arm64 for Apple silicon or x64 for Intel. Check [current ChatGPT requirements](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app) separately. If no compatible desktop app is available, choose a working signed-in Codex CLI. Desktop links and app following require a compatible client. [Intel support dates](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex) apply to the host and CLI.

If you use the CLI alone, leave desktop app selection empty to follow an independent CLI process. Open the DMG or extract the app ZIP. Open BJUT YanXiaoBei.app, select English in the installer, then install into ~/Applications or another writable local folder. The installed copy can start at login, download the verified DMG for its architecture and restart. A one-time or source run opens GitHub for manual upgrades. Use the installed app’s Uninstall action to move it to Trash. Keep settings to reuse them. Uninstall.command is for the source package.

### Linux

Target desktops are Ubuntu 22.04 and 24.04 and Debian on x64 and ARM64. Use X11 or XWayland, Python 3 and a session that permits Electron’s sandbox with user namespaces. A headless server cannot display the pet. Run `uname -m` and choose x64 for x86_64 or arm64 for aarch64. The [Linux desktop app preview](https://learn.chatgpt.com/docs/linux/linux-app) lists Ubuntu 24.04 and Debian 13 among supported systems. Use a compatible signed-in Codex CLI on Ubuntu 22.04 or if the desktop app is unavailable.

Verify the matching .tar.gz and .sha256 from the same build. Extract to a new folder. From that folder run `./yanxiaobei` for portable use or `./install.sh --lang en` for a per-user installation. Use `--lang zh-CN` for Simplified Chinese. Select the CLI executable if it is missing from PATH. Enable launch at login in the installed copy. Following a running client or CLI and opening a task link are separate features. Links require a desktop handler.

Check for updates opens the release page for a compatible download. Quit the pet, verify and extract the new package into another folder, then run `./install.sh`. To uninstall, run `~/.local/share/BJUT-YanXiaoBei/uninstall.sh` after quitting. The installer uses a per-user directory. Personal settings remain in `$XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json` or `~/.config/BJUT-YanXiaoBei/linux.json` by default.

### Everyday use and diagnostics

Drag the pet to move it. Right-click to show or hide quota and tasks, change scale, hide task titles or quit. Select a task to request its original conversation in a compatible desktop client. The 5H and 7D bars show remaining quota. For a weekly-only plan the 5H row says there is no separate five-hour limit. No quota data means the service has not provided a usable figure.

Use Run diagnostics to check the data service, task signals, quota and updates. If data is missing, verify your Codex sign-in, CLI and permissions first. Retry after reconnecting. Check the network and proxy for a GitHub timeout. Review any copied report before sharing. Enable completion notifications only if you want them and allow them in system settings. The Windows script edition has no system notification switch.

### Native artwork only

Copy the extracted codex-native/bjut-yanxiaobei folder into the pets folder under CODEX_HOME, normally `~/.codex/pets`. Refresh Pets in the compatible host and select BJUT YanXiaoBei. To remove it, switch pets first and delete only that folder. The host controls its language and menus.

### Extract before opening a ZIP

On Windows right-click the ZIP and choose Extract All. On Mac double-click the ZIP in Finder. Use a new folder you can keep. Open the extracted folder and locate VERSION.txt and START-HERE.html for script or source packages. Portable EXEs need their runtime folder. A DMG opens as a disk image. You can install directly from it.

### Windows setup and script troubleshooting

- Run a task in the signed-in Codex app first. Close the old pet from its menu. A second launch cannot create another pet. Verify the running version with Run diagnostics after installation.
- In Setup, Browse to an empty folder on a local fixed drive. A full drive root such as D:\ becomes D:\BJUT-YanXiaoBei. A relative path such as D: is invalid. The full path can contain up to 172 characters. Check the desktop shortcut and startup choices. Choose Install, then Launch now.
- Use Setup to move an existing installation. Keep 0.3.0 at its original path until it is moved by Setup. For 0.3.1 or later you may also disable startup, wait three seconds, quit, move the whole folder including .yanxiaobei-install and Uninstall.exe, then open YanXiaoBei.exe and check shortcuts. If both copies exist, verify their locations first. If the original or marker was lost, confirm reinstallation in an empty folder. Other files stay where they were.
- For scripts only, download the matching Windows installer from [Node.js](https://nodejs.org/en/download). Node 24 LTS is recommended. Keep Add to PATH enabled. Extra native module build tools are unnecessary. Reopen Command Prompt and run `node --version`. If a version of at least 22 does not appear, check installation and PATH.
- Keep Codex open. Double-click Start.vbs inside windows-companion. The normal launcher hides its terminal. For problems run Start-Debug.cmd and read the message. Keep the entire folder in place. If VBScript is restricted, see the PowerShell method in docs/INSTALL.en.md and follow local policy.
- On first successful script launch a new user gets a login watcher. It waits for a Codex window. Disable startup in the pet menu if preferred. After manually closing the pet, use the launcher or wait for the next Codex session. If an old private copy returns, disable its own watcher or shortcut first. Leave unrelated Node and PowerShell processes running.

### Native artwork step by step

Find the inner bjut-yanxiaobei folder containing pet.json and spritesheet.webp. On Windows paste `%USERPROFILE%\.codex\pets` into the File Explorer address bar. On Mac use Finder → Go → Go to Folder and enter `~/.codex/pets`. If CODEX_HOME is set, use its pets subfolder. Create the pets folder if necessary, back up an existing copy, then copy the inner folder once. Refresh Pets, select BJUT 燕小北 and use the pet menu or /pet. A host without v2 pet support cannot load these assets. Physical Mac host testing is still pending. No Node.js, npm or PowerShell is needed for manual artwork installation.

### Mac source build step by step

A downloaded app already includes its runtime. Only use these steps for the source archive bjut-yanxiaobei-macos.zip.

1. Install [Node.js and npm](https://nodejs.org/en/download), then extract the archive. Press Command + Space and open Terminal.
2. Type cd followed by a space. Drag the extracted macos-companion folder into Terminal and press Return. Run `node --version`. Expect v22.12.0 or later. If the command is missing, complete installation and reopen Terminal first.
3. Run `npm ci` to download dependencies. Warnings can be harmless. Stop on npm errors or download failures and keep a redacted error message.
4. Run `npm run prepare-assets` and then `npm test`. When both succeed, choose one build command. Use `npm run pack:arm64` on Apple Silicon or `npm run pack:x64` on Intel.
5. Find the complete BJUT YanXiaoBei.app under macos-companion/dist and copy it to Applications or your personal Applications folder. Open it there and check for the pet or menu bar icon before closing Terminal. Future launches need only the app. Keep the source for troubleshooting. The foreground development command npm start depends on Terminal. Start.command runs source in the background after dependency installation.
6. If connection fails, choose the actual Codex app and a working CLI from the menu. Run `command -v codex` to locate the CLI. Finder may use a different PATH. Choose the executable, then reconnect the bridge and run diagnostics.

### Everyday controls, updates and removal

Drag the pet or panel header. Select the triangle beside the task counts to expand or collapse tasks. On Mac you can also select the summary. The quota × hides that panel only. Restore panels or clear alerts from the context menu. Mac's menu bar icon can recover the pet. Double-clicking brings a supported Codex desktop client forward. Only recent local Codex activity appears. Ordinary ChatGPT conversations are excluded.

The reset label reports a count without redeeming it. A dash means unknown and ×0 means none remain. Completion or failure alerts expire after about ten minutes. Manual refresh cannot force Codex to change quota early. A list timeout may leave a valid quota reading visible.

Windows EXE 0.3.2 and later offer Start this copy with Codex when another valid copy owns startup. Mac login startup and visibility while Codex runs are independent. Verify Login Items after moving or upgrading. Turn off startup and quit before moving the entire app. On a new volume confirm the original is gone before choosing Use current location.

A stable build offers newer stable releases. Candidates can also offer later candidates. Skipping for now may show the prompt at the next launch. Ignoring a version waits for a newer release. Only a standalone Windows script package updates its scripts in place. From Git or a full source tree, use Git or extract a new standalone package separately. If an older updater fails and repair is unavailable, keep the old folder, extract into a new one and run the new Start.vbs. Preserve backups until the new window is confirmed.

A Windows script uninstall starts only through Uninstall.vbs. Keeping settings retains shared preferences and caches. Clearing them affects other copies. Mac source removal through Uninstall.command leaves installed apps in place. Keep preferences when continuing with the app. Leave your Codex account and sessions intact.

### Detailed guides in this archive

- For Windows, native artwork and Linux, open docs/INSTALL.en.md.
- For Mac setup, signing and troubleshooting, open the English section of docs/MACOS.md.
- For interface examples and troubleshooting, see docs/PREVIEW.en.md and docs/FAQ.en.md.
- For local data and sharing diagnostics, see the English section of docs/PRIVACY.md.
- For testing and maintenance, see docs/ARCHITECTURE.en.md and docs/RELEASE.en.md. See docs/CHANGELOG.en.md for version history.
