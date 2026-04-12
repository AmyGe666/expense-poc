# Object Page - Upload Document & Rule Mapping 功能说明

## ✅ 已实现的功能

### 1. Upload Document 按钮

**位置**: Policy对象页面，header区域的操作按钮

**功能**:
- 点击按钮打开文件上传对话框
- 选择文件 (PDF, DOCX, TXT)
- 自动上传并分块处理
- 显示处理结果

**流程**:
1. 用户点击 "Upload Document" 按钮
2. 弹出上传对话框
3. 选择文件 (最大10MB)
4. 点击 "Upload & Process"
5. 系统自动执行:
   - 上传文件到服务器
   - 提取文本内容
   - 分割成chunks (500字符/chunk，50字符重叠)
   - 保存到数据库
6. 显示成功消息，包含创建的chunk数量
7. 自动刷新页面，显示新上传的文档

### 2. Rule Mapping 按钮

**位置**: Policy对象页面，header区域的操作按钮

**功能**:
- 显示当前policy的所有document chunks
- 为每个chunk选择关联的rules
- 支持一个chunk关联多个rules
- Rule选择带有Search Help（MultiComboBox）
- 保存所有mappings到数据库

**流程**:
1. 用户点击 "Rule Mapping" 按钮
2. 系统加载:
   - 当前policy的所有documents和chunks
   - 当前policy的所有rules
   - 现有的chunk-rule mappings
3. 显示mapping对话框，包含表格:
   - Chunk # - chunk序号
   - Document - 文档名称
   - Content Preview - chunk内容预览
   - Mapped Rules - 下拉多选框（带搜索）
4. 用户为每个chunk选择多个rules
5. 点击 "Save Mappings"
6. 系统:
   - 删除旧的mappings
   - 创建新的mappings
   - 保存到ChunkRuleMapping表
7. 显示成功消息
8. 刷新页面

## 🎨 UI特性

### Upload Dialog
- **标题**: Upload Policy Document
- **大小**: 500px × 300px
- **控件**:
  - FileUploader - 文件选择器
  - 支持的格式提示
  - Information MessageStrip
- **按钮**:
  - Upload & Process (主要按钮，带图标)
  - Cancel

### Rule Mapping Dialog
- **标题**: Rule Mapping - Map Chunks to Rules
- **大小**: 900px × 600px (可调整大小，可拖动)
- **控件**:
  - Information MessageStrip - 使用说明
  - Table - 显示所有chunks
  - MultiComboBox - 为每个chunk选择多个rules
- **按钮**:
  - Save Mappings (主要按钮，带图标)
  - Cancel

### MultiComboBox 特性
- 显示格式: "ruleID - category"
- 例如: "HOTEL_TIER1_MAX - Accommodation"
- 支持搜索过滤
- 支持多选
- 自动保存已选择的rules

## 📊 数据模型

### Chunk
```javascript
{
    chunkID: String,          // Chunk的ID
    documentName: String,     // 所属文档名称
    chunkIndex: Integer,      // Chunk序号
    content: String,          // 文本内容
    contentLength: Integer,   // 内容长度
    selectedRules: [String]   // 选中的Rule IDs数组
}
```

### Rule (显示在MultiComboBox中)
```javascript
{
    ID: String,              // Rule ID
    ruleID: String,          // Rule标识符 (HOTEL_TIER1_MAX)
    category: String,        // 类别 (Accommodation)
    // ... 其他字段
}
```

## 🔧 技术实现

### 文件结构
```
app/policy-management/webapp/ext/
├── controller/
│   └── PolicyExtension.controller.js  # 主控制器
└── fragment/
    ├── UploadDialog.fragment.xml      # 上传对话框
    └── RuleMappingDialog.fragment.xml # 映射对话框
```

### Controller方法
- `onUploadDocument()` - 打开上传对话框
- `onFileChange()` - 文件选择处理
- `onConfirmUpload()` - 上传和处理文档
- `onCancelUpload()` - 取消上传
- `onRuleMapping()` - 打开映射对话框并加载数据
- `onRuleSelectionChange()` - Rule选择变更
- `onSaveMappings()` - 保存所有mappings
- `onCancelMapping()` - 取消映射

### API调用

#### 上传文档
```javascript
POST /policy/uploadPolicyDocument
{
    policyID: "EXP_TRAVEL_2026",
    fileName: "policy.pdf",
    content: "<base64>",
    mimeType: "application/pdf"
}
```

#### 处理文档
```javascript
POST /policy/processDocument
{
    documentID: "uuid",
    chunkSize: 500,
    overlapSize: 50
}
```

#### 创建映射
```javascript
POST /policy/mapChunkToRule
{
    chunkID: "chunk-uuid",
    ruleID: "rule-uuid",
    relevanceScore: 1.0,
    notes: "Manually mapped via UI"
}
```

#### 查询数据
```javascript
// 获取documents和chunks
GET /policy/PolicyDocument?$filter=policy_ID eq {id}&$expand=chunks($expand=ruleMappings($expand=rule))

// 获取rules
GET /policy/PolicyRule?$filter=policy_ID eq {id}
```

## 🎯 使用场景

### 场景1: 上传新文档
1. 进入Policy对象页面
2. 点击 "Upload Document"
3. 选择 `test-policy.txt` 文件
4. 点击 "Upload & Process"
5. 等待处理完成
6. 查看 "Policy Documents" 部分，看到新文档
7. 点击文档，查看生成的chunks

### 场景2: 手动映射Chunks到Rules
1. 进入Policy对象页面
2. 点击 "Rule Mapping"
3. 在表格中看到所有chunks
4. 对于Chunk #0 (包含 "Beijing" 和 "1500"):
   - 打开 "Mapped Rules" 下拉框
   - 搜索 "HOTEL"
   - 选择 "HOTEL_TIER1_MAX - Accommodation"
5. 对于Chunk #1 (包含 "meal" 和 "200"):
   - 选择 "MEAL_TIER1_MAX - Meals"
6. 可以为一个chunk选择多个rules
7. 点击 "Save Mappings"
8. 查看成功消息

### 场景3: 查看和修改现有Mappings
1. 点击 "Rule Mapping" 按钮
2. MultiComboBox会显示已选择的rules
3. 可以添加或删除rules
4. 点击 "Save Mappings" 更新

## 🚀 测试步骤

1. **启动服务器**
   ```bash
   npm start
   ```

2. **打开应用**
   http://localhost:4004/policy-management/webapp/index.html

3. **进入Policy对象页面**
   - 点击 "EXP_TRAVEL_2026"

4. **测试Upload Document**
   - 点击header的 "Upload Document" 按钮
   - 选择文件: `/Users/I060231/Desktop/geasdcgit/expense-poc/test-policy.txt`
   - 点击 "Upload & Process"
   - 等待成功消息

5. **测试Rule Mapping**
   - 点击 "Rule Mapping" 按钮
   - 查看chunks列表
   - 为第一个chunk选择rules
   - 点击 "Save Mappings"
   - 验证保存成功

6. **验证数据**
   ```bash
   # 查看chunks
   curl http://localhost:4004/policy/DocumentChunk

   # 查看mappings
   curl http://localhost:4004/policy/ChunkRuleMapping?\$expand=rule,chunk
   ```

## 📝 注意事项

1. **文件大小**: 最大10MB
2. **文件格式**: PDF, DOCX, TXT
3. **Chunk大小**: 固定500字符，50字符重叠
4. **多选支持**: 一个chunk可以关联多个rules
5. **自动刷新**: 操作完成后自动刷新页面
6. **错误处理**: 所有操作都有错误提示
7. **BusyIndicator**: 长操作显示加载指示器

## 🎨 UI增强建议（未来）

1. 可配置chunk大小
2. 批量操作支持
3. 导入/导出mappings
4. 相似度推荐（基于关键词）
5. 可视化chunk-rule关系图
6. 支持编辑chunk内容
7. 支持预览文档原文

## ✅ 已完成清单

- ✅ Upload Document按钮在对象页面
- ✅ 点击按钮打开上传对话框
- ✅ 自动上传和分块处理
- ✅ Rule Mapping按钮在对象页面
- ✅ 显示所有chunks和rules
- ✅ MultiComboBox支持多选
- ✅ Search help (搜索和过滤)
- ✅ 保存chunk-rule mappings
- ✅ 错误处理和用户反馈
- ✅ 自动刷新数据

现在去测试吧！🎉
