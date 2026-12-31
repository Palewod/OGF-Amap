# OGAP 地图 · 华夏共和国

[线路编号样式与绘图标签](https://palewod.github.io/OGF-Amap/huaxia/badges.html) · [地图](https://palewod.github.io/OGF-Amap/) · [每日同步及手动运行](https://github.com/Palewod/OGF-Amap/actions/workflows/daily.yml)

- index.html 和 huaxia/index.html 分别是根入口和子目录入口。huaxia 存放前端、地图分块及交通数据。
- tools/refresh.py 在临时目录抓取与构建。全国范围包含国界、城市、轨道与公交关系、站点、植被、运动场地和机场设施。tools/areas.json 定义 24 个精细道路、建筑和兴趣点窗口。其余区域的在线底图由上游更新。
- 每日北京时间 04:17 触发，运行时间可能排队。源数据来自 OpenGeofiction，关系 R28652。若接口失败、数据显著缩水或构建失败，检查 Actions 日志，修复后选择 Run workflow。发布状态以 Pages 部署结果为准。
- 本地需 Python 3.12、curl 和工作流列出的 Python 依赖。运行 python tools/refresh.py 会更新当前工作副本。传入旧数据目录的绝对路径可离线演练，不改网站。
- 移动端兼容性为发布检查项。安装 Playwright 与 Chrome 后运行 node tests/mobile.cjs。传入线上 index.html 地址可检查已部署版本。测试模拟无原生解压和首次请求失败，检查华夏公共交通实际绘制。另需在真机检查切换图层、旋转屏幕及弱网恢复。
- fflate 0.8.2 用于兼容移动浏览器，许可证见 huaxia/fflate-LICENSE.txt。

## 地表与交通标注

- tools/surfaces.py 按 OGF 原始标签生成 hx-surfaces 矢量瓦片。支持灌丛、荒原、果园、葡萄园、运动场、田径跑道、机场跑道、滑行道、停机坪和直升机坪。线状跑道宽度按用途与比例尺示意。日常同步会重建这些瓦片，也可[单独重建](https://github.com/Palewod/OGF-Amap/actions/workflows/surfaces.yml)。
- 全境首屏不加载地表细节。Z10.5 起按视野读取。使用 node tests/surfaces.cjs 复查地表、线路编号密度和有轨电车、轻轨图标，使用 node tests/fades.cjs 检查渐变与隐藏规则。

## 持续维护原则

- 以约 8 GB 内存的手机和内嵌浏览器为重要使用场景。修改底层机制时检查启动、连续拖动、切层、旋转、后台恢复和弱网，以及数据增长后的带宽、内存上限和维护成本。
- 全国概览只需小比例尺信息。放大后按视野加载，点击站点后再读取线路关系。切层、离开视野或关闭面板时回收不再需要的数据。公交站和轨道站共用站点卡片。
- 相同标签、等级和人口使用相同规则。不要按特定地名、坐标、颜色或关系编号修补显示效果。回归测试可以使用具体坐标。缺失的站点关系不由前端猜测。
- 在标注清晰度、地图细节与响应速度之间保持平衡。性能对比要说明测试环境和限制，区分页面 JS 堆、画布像素与设备总内存。见 [性能记录](PERFORMANCE.md)。
