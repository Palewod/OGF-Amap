# OGF-Amap 华夏共和国

[地图](https://palewod.github.io/OGF-Amap/) · [每日同步及手动运行](https://github.com/Palewod/OGF-Amap/actions/workflows/daily.yml)

- index.html 和 huaxia/index.html 分别是根入口和子目录入口。huaxia 存放前端、地图分块及交通数据。
- tools/refresh.py 在临时目录抓取与构建。全国范围包含国界、城市、轨道与公交关系及站点。tools/areas.json 定义 24 个精细道路、建筑和兴趣点窗口。其余区域的在线底图由上游更新。
- 每日北京时间 04:17 触发，运行时间可能排队。源数据来自 OpenGeofiction，关系 R28652。若接口失败、数据显著缩水或构建失败，检查 Actions 日志，修复后选择 Run workflow。发布状态以 Pages 部署结果为准。
- 本地需 Python 3.12、curl 和工作流列出的 Python 依赖。运行 python tools/refresh.py 会更新当前工作副本。传入旧数据目录的绝对路径可离线演练，不改网站。
- 移动端兼容性为发布检查项。安装 Playwright 与 Chrome 后运行 node tests/mobile.cjs。传入线上 index.html 地址可检查已部署版本。测试模拟无原生解压和首次请求失败，检查华夏公共交通实际绘制。另需在真机检查切换图层、旋转屏幕及弱网恢复。
- fflate 0.8.2 用于兼容移动浏览器，许可证见 huaxia/fflate-LICENSE.txt。
