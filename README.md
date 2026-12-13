# 天气预报与历史归档 · RuoYi-Cloud

同一地点、同一历史日期被重复查询时，如何知道服务是否真的读到了数据库？项目把数据来源写进响应，并用测试分别核对首次归档与再次读取。

**Java 17 · Spring Cloud · OpenFeign · MyBatis · MySQL · Quartz · Vue**

## 从一次查询开始

1. [天气接口](ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/controller/WeatherController.java)提供城市搜索、坐标反查、按日期查询及个人收藏。默认前端展示七天预报。
2. [WeatherService](ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/service/WeatherService.java)优先查历史归档。成功补齐归档后返回 `_storage=history-database-saved`，再次命中返回 `_storage=history-database`。预报快照与历史再分析数据分开标记。
3. [WeatherMapper](ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/mapper/WeatherMapper.java)和[表结构](sql/weather.sql)展示缓存、收藏、查询记录与历史数据的存储方式。历史表以位置、日期和来源类型构成唯一键。

## 定时采集与失败处理

[定时任务](ruoyi-modules/ruoyi-job/src/main/java/com/ruoyi/job/task/WeatherCollectTask.java)支持按当地日期增量采集及连续 1 至 31 天的区间补采。它通过 [OpenFeign](ruoyi-api/ruoyi-api-system/src/main/java/com/ruoyi/system/api/RemoteWeatherCollectionService.java) 调用[内部接口](ruoyi-modules/ruoyi-system/src/main/java/com/ruoyi/system/controller/WeatherCollectionController.java)。未确认入库时任务停止并报错，之前成功写入的日期保留。

## 验证与集成

- Node.js 24 下执行 `node weather-validation/test_ui.cjs` 和 `node weather-validation/test_window.cjs`，离线检查预报渲染、接口失败、日期边界及未来 24 小时出行窗口。测试用恒等函数代替繁简转换。
- [历史读写测试](weather-validation/WeatherHistoryContractTest.java)使用测试替身核对外部请求与数据库操作次数。[降级注册检查](weather-validation/WeatherFallbackRegistrationCheck.java)核对 Spring 能否发现降级工厂。Java 测试需要完整若依模块的类路径。
- 基于 RuoYi-Cloud 3.6.8 的业务模块摘录，包含定时采集更新。集成时按同名目录合入原工程，将 AutoConfiguration.imports 中的新增行追加到现有文件，保留原注册项。先在测试库初始化若依表，再执行天气 SQL。
- 保留[天气交互源码](ruoyi-ui/public/weather)和精选城市索引。完整若依框架、容器镜像、地标图片及第三方浏览器包未收录。完整页面依赖原工程的 plates、Three.js r170 与 OpenCC 静态资源。

原框架许可见 [LICENSE](LICENSE)，城市数据来源及许可见 [GeoNames 说明](ruoyi-ui/public/weather/GEODATA-LICENSE.txt)。
