# 发布页面模板

`src/components/publish/PublishTemplate.vue` 提供上传前、上传中和编辑三种界面，结构按小红书发布视频截图实现。`PublishCenter.vue` 负责接入现有数据与业务；新建视频默认进入小红书模板，多平台编辑器通过顶部入口保留。

## 复用方式

- Props：`form`（标题、正文、话题）、`video`、`cover`、`upload`（真实进度与错误）、`accountName`、`canPublish`、`submitting`、`accent`。
- Slots：`account`、`cover`、`collection`、`declaration`、`schedule`。其他平台可替换这里的表单与能力。
- Events：`upload`、`library`、`remove`、`save`、`publish`、`advanced`。上传与发布请求由使用方处理，模板不直接提交。
- 布局：桌面左侧编辑、右侧 sticky 手机预览；760px 以下单列，预览顺序位于编辑内容之后。
- 草稿保存 `editorTemplate` 标识，旧草稿继续使用原编辑器；新模板草稿重新进入对应模板。

已接入：原有分片上传、素材库、自动截帧及封面编辑、标题正文与话题、账号选择、合集、内容声明、原创声明、定时、草稿和发布确认流程。

未接入的小红书能力：PK 封面、章节、用户搜索、地点组件、群聊、引用笔记、路线与平台活动。入口禁用或显示未接入，不持久化无效字段。截图中的“智能推荐”使用实际视频抽帧，不宣称有 AI 推荐能力；手机展示是本地预览。

验收不需要调用真实发布。使用组件渲染测试检查状态和事件，构建检查 Vue/样式编译；浏览器视觉验收需先获得用户许可。

## 统一视觉规范

所有发布页共用 `src/styles/publish.scss`：主色 `#2563eb`、悬停色 `#1d4ed8`、白色卡片、浅灰 `#f5f6f8` 表单底色。卡片圆角 16px，控件圆角 10px。新增平台沿用 `--publish-*` 变量和 Element Plus 控件，不另设平台色表单。平台标识和成功、失败提示保留语义颜色。

小红书与抖音保留各自上传、编辑及预览布局，共用现有账号、封面、合集、上传与发布逻辑；不要为了统一外观改变平台字段或提交协议。抖音模板为 `DouyinPublishTemplate.vue`，首页根据选中账号传递 `platform` 和 `account` 参数。
