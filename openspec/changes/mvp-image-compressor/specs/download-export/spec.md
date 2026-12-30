# Spec Delta

## Purpose

让用户把压缩后的图片保存到本地设备，支持单张下载和将全部已完成结果打包为一个 zip 文件下载。

## ADDED Requirements

### Requirement: 单张下载
每个已完成的任务 SHALL 提供单张下载操作，下载的文件内容 SHALL 为该任务的压缩结果，文件名遵循 `{原文件名去扩展名}-compressed.{输出扩展名}` 规则（JPEG 为 `jpg`，PNG 为 `png`，WebP 为 `webp`）。

#### Scenario: 下载 JPEG 输出
- **WHEN** 用户对原文件 `photo.png`、输出格式为 JPEG 的已完成任务点击下载
- **THEN** 浏览器下载名为 `photo-compressed.jpg` 的文件，其内容为该任务的压缩结果且字节大小与展示一致

#### Scenario: 下载 WebP 输出
- **WHEN** 用户对原文件 `banner.jpeg`、输出格式为 WebP 的已完成任务点击下载
- **THEN** 浏览器下载名为 `banner-compressed.webp` 的文件

#### Scenario: 文件名含多个点
- **WHEN** 原文件名为 `my.photo.v2.png`
- **THEN** 下载文件名为 `my.photo.v2-compressed.{输出扩展名}`

### Requirement: 下载可用性
只有已完成状态的任务 SHALL 提供可用的下载操作；等待中、处理中或失败的任务 SHALL NOT 可下载。

#### Scenario: 未完成任务不可下载
- **WHEN** 任务处于等待中、处理中或失败状态
- **THEN** 该任务的下载操作不可用

### Requirement: 批量 zip 下载
应用 SHALL 提供"打包下载全部"操作，将所有已完成任务的结果打包为一个 zip 文件下载，zip 文件名为 `compressed-images.zip`。等待中、处理中或失败的任务 SHALL NOT 包含在 zip 中。

#### Scenario: 打包下载全部已完成结果
- **WHEN** 有 3 个已完成任务和 1 个失败任务，用户点击打包下载全部
- **THEN** 浏览器下载 `compressed-images.zip`，其中恰好包含 3 个已完成任务对应的压缩文件

#### Scenario: 无可下载结果时禁用打包下载
- **WHEN** 没有已完成的任务
- **THEN** 打包下载全部的操作不可用

### Requirement: zip 内文件名去重
当多个已完成任务按命名规则产生相同文件名时，zip 内 SHALL 对这些文件重命名以避免互相覆盖，且每个文件内容对应各自的任务结果。

#### Scenario: 不同目录的同名文件
- **WHEN** 用户先后输入 `a/photo.png` 和 `b/photo.png`，均为已完成任务且输出格式相同
- **THEN** zip 中包含两个文件（例如 `photo-compressed.png` 与 `photo-compressed-1.png`），内容分别对应各自任务，不互相覆盖

### Requirement: 打包下载不依赖服务端
zip 文件的生成 SHALL 在用户浏览器内完成，下载过程不向服务器上传图片数据。

#### Scenario: 本地生成压缩包
- **WHEN** 用户触发打包下载全部
- **THEN** zip 数据由浏览器本地生成并直接触发下载，期间无包含图片数据的网络请求
