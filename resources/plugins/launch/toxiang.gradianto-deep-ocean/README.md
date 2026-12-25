<img src="assets/icon.png" width="96" alt="Gradianto Deep Ocean icon">

# IDEA-Theme

**IDEA-Theme** 是一套把 IntelliJ IDEA 非常受欢迎的 **Gradianto Deep Ocean** 主题（New UI 版本）移植到 [Orca](https://github.com/stablyai/orca) 的深色主题插件：一套插件同时提供深海蓝配色、Gradianto 编辑器语法高亮、配套终端调色板、Atom Material 风格文件图标和 JetBrains Mono 字体。

![IDEA-Theme 封面](assets/cover.png)

纯数据插件（`execution: "data"`）：**不运行任何代码，不需要审批，不申请任何权限**。需要 Orca **1.4.253** 或更高版本。

## 特性一览

| 能力 | 内容 |
| --- | --- |
| 🎨 应用主题 | **Gradianto Deep Ocean**：窗口、侧边栏、标签页、弹窗、输入框、聊天区、差异视图和 Git 状态色 |
| 🖍️ 编辑器高亮 | Gradianto Deep Ocean New 编辑器配色，完整映射为 Orca `tokenColors` |
| 🖥️ 终端配色 | 深海底色终端调色板，背景 `#1a2136`、前景 `#a8afbe`，ANSI 色取自 Gradianto 继承的 Darcula Block Terminal |
| 🗂️ 文件图标 | **Atom Material Icons**：精选移植的文件/文件夹图标主题（214 个扩展名、175 个文件名、60 个目录名，收起/展开两套文件夹图标） |
| 🔤 字体 | **JetBrains Mono**：IDEA 默认编辑器/控制台字体，内置 Regular、Italic、Bold、Bold Italic 四个 WOFF2 字体面 |
| 🧭 代码缩略图 | 配合 Orca 原生 Minimap 提供 CodeGlance Pro 风格缩略图：背景使用编辑器色 `#161c2d`，语法色跟随本主题 |

## 效果预览

![编辑器中的 Gradianto Deep Ocean 语法高亮](assets/screenshots/editor.png)

*编辑器：深海蓝底色上的 Gradianto 语法高亮。*

![终端主题设置中的 Gradianto Deep Ocean 预览](assets/screenshots/terminal.png)

*终端：`Gradianto Deep Ocean` 深色终端主题与 ANSI 调色板预览。*

## 安装

从 Orca 插件市场（发布后）搜索 **Gradianto Deep Ocean** 安装，或直接使用命令行：

```sh
# 从 GitHub 安装
orca plugin install Toxiang/IDEA-Theme

# 或在本地插件目录安装
orca plugin install .
```

也可以在 Orca 的 **Settings → Plugins** 中通过 Git 仓库地址安装。

## 启用与推荐设置

安装完成后，到 Orca 设置里选择本插件提供的主题和字体：

1. **Settings → Appearance**
   - **Theme**: `Gradianto Deep Ocean`
   - **Terminal theme**: `Gradianto Deep Ocean`
   - **File icons**: `Atom Material Icons`
   - **Editor / Terminal font**: 选择本插件提供的 `JetBrains Mono`（Orca 会在插件字体名后附带插件标识，如 `JetBrains Mono (toxiang.gradianto-deep-ocean)`）
   - **Interface font**（可选）：`Microsoft YaHei UI`（Windows 系统字体，未随插件打包，在字体下拉框中可选）
2. **Settings → Editor → General → Minimap**：打开“小地图”。Orca 原生 Minimap 会使用本主题的编辑器背景和语法高亮，效果对应 CodeGlance Pro 的代码缩略图。
3. 推荐编辑器设置：字号 `15`、字重常规、行高自动、连字 `Auto`（对 JetBrains Mono 自动启用）、自动换行开启、行内 Git blame 关闭。

> Orca 的插件不能自动修改编辑器偏好设置，以上字体、字号和 Minimap 需要手动选择一次。

## 详细介绍

### 1. 应用主题与代码高亮

主题对照 IntelliJ IDEA 中实际使用的 `Gradianto Deep Ocean New`（UI 主题 `Gradianto_deep_ocean_new.theme.json` + 编辑器配色 `Gradianto_deep_ocean_new.xml`）制作，并补齐了 Gradianto 继承自 Darcula 的属性（HTML/XML 标签、属性、注解、正则等）。

主要颜色：

| 区域 | 颜色 |
| --- | --- |
| 编辑器背景 / 文字 | `#161c2d` / `#a8afbe` |
| 主工作区 / 聊天画布 | `#161c2d` / `#1f2434` |
| 侧边栏 / 树 | `#24334a`（悬停 `#324565`，当前项 `#39487e`） |
| 标签栏 / 当前标签 | `#243647` / `#324d65` |
| 弹窗 / 边框 / 分隔线 | `#243145` / `#2b3858` / `#35435c` |
| 主按钮 / 链接 | `#4a75a2`（白字）/ `#e7e3ac` |
| 关键字 / 字符串 / 数字 | `#cc844f` / `#75aa5f` / `#8fb2ce` |
| 类名 / 函数声明 / 接口 | `#c6c45e`（粗体）/ `#8ec1ff` / `#c6a02f`（粗体） |
| 局部变量 / 参数 / 字段 | `#c66d5e` / `#c675b9` / `#9876aa` |
| 常量 / 注释 / 正则 | `#5067aa`（粗斜体）/ `#647f94` / `#6897bb` |
| 文档注释 / 标签 | `#517d46`（斜体）/ `#56854b`（粗体） |
| HTML 标签 / 属性 / 注解 | `#e8bf6a` / `#bababa` / `#bbb529` |
| Diff 新增 / 删除背景 | `#1f3931` / `#342f45`（强调 `#345033` / `#3f354a`） |

### 2. Atom Material Icons 文件图标

- 来源：[Atom Material Icons](https://github.com/mallowigi/a-file-icon-idea) 97.0.0（作者 Elior "Mallowigi" Boukhobza，MIT 许可）
- 覆盖 **214 个常见扩展名**（Java、Kotlin、Groovy、Gradle、Vue、JS/TS、Python、Go、Rust、C/C++、HTML/CSS/SCSS、JSON/YAML/TOML、属性文件、图片/音视频/压缩包/字体、Terraform、微信小程序等）
- 覆盖 **175 个常见配置文件名**（`package.json`、`pom.xml`、`build.gradle`、`vite.config.*`、`docker-compose.yml`、`.env*`、`README`、`LICENSE`、各类 lint 配置等）
- 覆盖 **60 个常见目录名**，同时提供收起与展开两套图标（如 `src`、`test`、`.github`、`.idea`、`java`、`main`、`node_modules` 等）
- 包含默认文件、文件夹和展开文件夹图标；共 **512 条映射、314 个 SVG**，符合 Orca 单图标主题的限制

> Orca 的图标主题单主题上限为 512 条映射、512 个 SVG，而上游有 2800+ 个图标，因此做了常见类型的精选覆盖；未覆盖的文件类型会回退到默认文件图标。Atom Material Icons 的 UI 图标（工具栏、树装饰等）不属于 Orca 图标主题 API 范围。

### 3. JetBrains Mono 字体

- 版本：JetBrains Mono v2.304
- 字体面：Regular（400）、Italic、Bold（700）、Bold Italic，均为 WOFF2 内置在插件中
- 许可：SIL Open Font License 1.1（见 `licenses/JetBrainsMono-OFL.txt`）
- 在 Orca 的编辑器字体、终端字体和界面字体下拉框中都可以选到本插件提供的 JetBrains Mono

### 4. CodeGlance Pro 风格的 Minimap

Orca 的 Monaco 编辑器自带 Minimap 开关，开启方式：

- **Settings → Editor → General → Minimap**（中文界面为「编辑器与差异 → 小地图」）

本主题已为 Minimap 提供编辑器背景 `#161c2d` 和完整的 Gradianto 语法配色，点击/拖拽缩略图即可跳转位置。

CodeGlance Pro 的视口高亮、错误条、VCS 行高亮、悬停代码预览、右键快捷配置和自定义宽度（主编辑器 57 / Diff 78）属于 IntelliJ 编辑器内部扩展，Orca 插件 API 目前没有对应入口；本插件未包含 CodeGlance Pro 的任何代码或资源。

## 与 IDEA 原主题的差异

Orca 插件只能改颜色和提供数据资源，不能改应用布局，因此是配色与资源层面的复刻：

- **编辑器与外围的色度关系**：IDEA 中编辑器背景是偏紫的深海军蓝 `#161c2d`，外围（树、标签栏、工具栏、弹窗）是更偏蓝的 `#1c2739` / `#24334a` / `#243647`。Orca 的 `--background` 同时用作设置页背景和聊天画布基底，聊天画布还会被自动向 `--foreground` 抬高 5%。为保证主工作区保持编辑器那层偏紫的深色、侧边栏保持外围蓝色，`--background` 取 `#161c2d`，实际聊天画布为 `#1f2434`。代价是设置页主背景比 IDEA 的 `#1c2739` 略深、略偏紫。
- **注释**：Orca 的代码高亮只有单一的 `comment` 类别，行注释和块注释无法区分，统一使用 Gradianto 定义的块注释色 `#647f94`。文档注释仍保留为 `#517d46` 斜体。
- **语义高亮**：IntelliJ 能按语义区分接口、字段、参数、类型参数等；Orca 依赖语法作用域，只有语法里带有对应作用域的 token 才会单独着色。
- **对比度下限**：Orca 会静默丢弃对比度不足的 token，因此做了最小幅度的可读性调整：
  - 编辑器选区使用 `#28509ecc`（80% 不透明度），否则 `#c1c1c1` 文字在 `#28509e` 上只有 4.3:1，会被 Orca 丢弃；
  - Gradianto 的文档注释标签值 `#805d36` 对编辑器背景只有 2.86:1，低于 Orca 的 3:1 下限，因此未单独使用；
  - 主按钮保留 Gradianto 的 `#4a75a2`，配白色文字为 4.82:1，刚好通过。
- **终端**：背景取 Gradianto 的 `CONSOLE_BACKGROUND_KEY` `#1a2136`，前景取编辑器文字 `#a8afbe`，ANSI 色取自 Gradianto 继承的 Darcula Block Terminal 调色板（`black` 提亮为 `#222f44` 以免在深蓝背景上不可见）。
- **界面动画与跳转效果**：IDEA 的新 UI 动画（标签页切换动画、工具窗口展开动画、Laf 动画）、Rainbow Brackets 彩虹括号/缩进参考线等属于 IntelliJ 编辑器内部扩展，Orca 插件 API 无法注入 CSS 动画或修改编辑器括号着色；本主题保留对应的选中态/悬停态/激活态颜色和 Orca 自带的平滑滚动、Minimap 跳转。
- **界面字体字号**：Orca 界面字体只有字体家族与整体缩放，没有独立字号输入框；字体家族可选择 Windows 的 Microsoft YaHei UI。

完整配色以 `themes/gradianto-deep-ocean.json` 为准。

## 常见问题

**Q：安装后在哪个菜单选择主题？**

Settings → Appearance：分别选择 Theme、Terminal theme、File icons，以及 Editor / Terminal font。

**Q：为什么字体列表里显示为 `JetBrains Mono (toxiang.gradianto-deep-ocean)`？**

Orca 会在插件提供的字体名称后追加插件标识，避免与系统字体或其它插件字体冲突；选择带本插件标识的条目即可。

**Q：为什么开启 Minimap 后看起来不是 CodeGlance Pro 的全部功能？**

Orca 原生 Minimap 已覆盖核心的代码缩略图和点击跳转，配色跟随本主题；CodeGlance Pro 的悬停预览、视口高亮、错误条、自定义宽度等属于 IntelliJ 编辑器私有能力，插件无法注入编辑器内部。

**Q：某些文件没有显示 Atom Material Icons 图标？**

Orca 图标主题每个主题最多 512 条映射，本插件覆盖了最常见的扩展名、配置文件名和目录名；少数类型会回退到默认文件图标。

**Q：主题是否需要批准或会运行代码？**

不需要。本插件是纯数据插件（`execution: "data"`），不包含可执行代码，也不申请任何权限。

## 开发与验证

```sh
orca plugin validate .    # Orca 官方严格校验（manifest、主题、图标、终端主题、字体）
node tools/validate.mjs   # 校验 Orca 渲染器会执行的对比度检查和 tokenColors
python tools/import_atom_icons.py   # 从本地 Atom Material Icons 插件 JAR 重新生成文件图标
orca plugin dev watch .   # 改动时热加载到 Orca（Ctrl-C 卸载）
```

- `tools/validate.mjs` 是零依赖的 Node 脚本，移植了 Orca 渲染器的对比度规则，用于在提交前发现会被 Orca 静默丢弃的低对比度 token。
- `tools/import_atom_icons.py` 会从本地 IDEA 的 Atom Material Icons 插件 JAR 中按精选清单重新生成 `icons/atom-material/` 和 `icons/atom-material.json`。

## 许可与致谢

- 本仓库自己的文件采用 [MIT](LICENSE) 许可。
- 配色方案来自 [Gradianto](https://plugins.jetbrains.com/plugin/12334-gradianto) 5.5（作者 thvardhan），详见 [NOTICE](NOTICE)。
- 文件/文件夹图标来自 [Atom Material Icons](https://github.com/mallowigi/a-file-icon-idea) 97.0.0（作者 Elior "Mallowigi" Boukhobza，MIT），许可全文见 `licenses/Atom-Material-Icons-MIT.txt`。
- 字体 JetBrains Mono 来自 [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) v2.304，采用 SIL Open Font License 1.1，许可全文见 `licenses/JetBrainsMono-OFL.txt`。
- CodeGlance Pro 仅作为功能灵感与说明来源，本插件未包含其代码或资源。
- 本插件为个人非官方移植，与 thvardhan、JetBrains、Elior "Mallowigi" Boukhobza、Nasller、Orca/Stably 均无隶属或背书关系。
