# Document Upload and Chunking Feature

## 概述

这个功能允许你上传政策文档（PDF, DOCX, TXT），自动将文档分成小块（chunks），并将这些chunks与政策规则（rules）进行映射关联。

## 📊 新增数据表

### 1. PolicyDocument (政策文档表)
存储上传的文档信息
- **fileName**: 文件名
- **fileSize**: 文件大小（字节）
- **mimeType**: 文件类型
- **content**: 文件二进制内容
- **status**: 处理状态 (Uploaded, Processing, Processed, Failed)
- **chunkCount**: 生成的chunk数量

### 2. DocumentChunk (文档块表)
存储从文档中提取的文本块
- **chunkIndex**: 块的顺序索引
- **content**: 文本内容
- **contentLength**: 内容长度
- **pageNumber**: 来源页码
- **startPosition**: 在文档中的起始位置
- **endPosition**: 在文档中的结束位置
- **embedding**: 向量嵌入（JSON格式，预留给向量数据库）
- **embeddingModel**: 使用的嵌入模型

### 3. ChunkRuleMapping (块规则映射表)
将文档块与政策规则关联
- **chunk**: 关联的文档块
- **rule**: 关联的政策规则
- **relevanceScore**: 相关性评分 (0.0 - 1.0)
- **mappingType**: 映射类型 (Manual, AutoML, Keyword, Semantic)
- **confidence**: 置信度 (0.0 - 1.0)
- **notes**: 映射说明

## 🎯 使用流程

### 步骤1: 上传文档

1. 打开应用: http://localhost:4004/policy-management/webapp/index.html
2. 点击任意政策进入对象页面
3. 点击页面右上角的 **"Upload Document"** 按钮
4. 选择文件 (支持 PDF, DOCX, TXT，最大10MB)
5. 点击 **"Upload"** 上传

上传后，系统会询问是否立即处理文档。

### 步骤2: 处理文档为Chunks

如果选择"是"，系统会：
- 从文档中提取文本
- 将文本分割成500字符的块（带50字符重叠）
- 保存所有chunks到数据库

默认参数：
- **chunkSize**: 500 字符
- **overlapSize**: 50 字符（相邻chunk之间的重叠）

### 步骤3: 自动映射Chunks到Rules

处理完成后，系统会询问是否自动映射chunks到rules。

自动映射基于**关键词匹配**：
- 检查chunk内容是否包含规则类别关键词
- 检查chunk是否提到threshold金额
- 检查chunk是否提到城市等级（Tier1/2/3）

示例：
- Chunk包含"hotel"、"accommodation" → 匹配到 HOTEL_xxx_MAX 规则
- Chunk包含"meal"、"dining" → 匹配到 MEAL_xxx_MAX 规则
- Chunk包含"Beijing", "Shanghai" → 匹配到 Tier1 规则

## 🔧 API 操作

### 1. 上传文档
```http
POST /policy/uploadPolicyDocument
Content-Type: application/json

{
  "policyID": "EXP_TRAVEL_2026",
  "fileName": "travel_policy_2026.pdf",
  "content": "<base64-encoded-content>",
  "mimeType": "application/pdf"
}
```

**返回:**
```json
{
  "documentID": "uuid",
  "fileName": "travel_policy_2026.pdf",
  "status": "Uploaded",
  "message": "Document uploaded successfully."
}
```

### 2. 处理文档为Chunks
```http
POST /policy/processDocument
Content-Type: application/json

{
  "documentID": "uuid",
  "chunkSize": 500,
  "overlapSize": 50
}
```

**返回:**
```json
{
  "documentID": "uuid",
  "chunkCount": 15,
  "status": "Processed",
  "message": "Document processed successfully. 15 chunks created."
}
```

### 3. 手动映射Chunk到Rule
```http
POST /policy/mapChunkToRule
Content-Type: application/json

{
  "chunkID": "chunk-uuid",
  "ruleID": "rule-uuid",
  "relevanceScore": 0.95,
  "notes": "This chunk explicitly mentions the hotel limit"
}
```

### 4. 自动映射所有Chunks
```http
POST /policy/autoMapChunksToRules
Content-Type: application/json

{
  "documentID": "document-uuid"
}
```

**返回:**
```json
{
  "mappingCount": 12,
  "message": "Auto-mapped 12 chunk-rule relationships."
}
```

## 📱 UI功能

### 对象页面新增

1. **Upload Document 按钮** - 在政策对象页面header
2. **Policy Documents 表格** - 显示已上传的所有文档
3. **Document Chunks 表格** - 在文档详情页显示所有chunks
4. **Rule Mappings 表格** - 在chunk详情页显示映射的规则

### 查看文档详情

1. 在政策对象页面，滚动到 **"Policy Documents"** 部分
2. 点击任意文档，查看详情：
   - 文件信息（名称、大小、类型）
   - 处理状态
   - Chunk数量
   - 所有chunks列表

### 查看Chunk详情

1. 在文档详情页，点击任意chunk
2. 查看：
   - Chunk内容（文本）
   - 位置信息
   - 关联的规则列表（Rule Mappings）
   - 相关性评分

## 🧪 测试示例

### 测试场景1: 上传并处理PDF

```bash
# 1. 准备一个测试PDF文档
# 内容示例：
# "Employees traveling to Beijing, Shanghai or Shenzhen (Tier 1 cities)
#  are allowed a maximum hotel accommodation expense of 1500 RMB per night."

# 2. 通过UI上传文档

# 3. 查看生成的chunks
curl http://localhost:4004/policy/DocumentChunk

# 4. 查看自动映射
curl http://localhost:4004/policy/ChunkRuleMapping
```

### 测试场景2: 使用API上传

```javascript
// 读取文件并转base64
const fs = require('fs');
const fileContent = fs.readFileSync('policy.pdf');
const base64Content = fileContent.toString('base64');

// 上传
fetch('http://localhost:4004/policy/uploadPolicyDocument', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        policyID: 'EXP_TRAVEL_2026',
        fileName: 'policy.pdf',
        content: base64Content,
        mimeType: 'application/pdf'
    })
});
```

## 🔮 未来扩展（向量数据库集成）

当前实现已经预留了向量嵌入的字段：
- `DocumentChunk.embedding` - 存储向量（JSON格式）
- `DocumentChunk.embeddingModel` - 记录使用的模型

### 未来步骤

1. **生成向量嵌入**
```javascript
// 调用OpenAI或其他嵌入API
const embedding = await getEmbedding(chunk.content);

// 保存到chunk
await UPDATE(DocumentChunk)
    .set({
        embedding: JSON.stringify(embedding),
        embeddingModel: 'text-embedding-ada-002'
    })
    .where({ ID: chunk.ID });
```

2. **存储到向量数据库**
```javascript
// 例如使用Pinecone, Weaviate, 或Qdrant
await vectorDB.upsert({
    id: chunk.ID,
    vector: embedding,
    metadata: {
        content: chunk.content,
        policyID: policy.policyID,
        chunkIndex: chunk.chunkIndex
    }
});
```

3. **语义搜索**
```javascript
// 用户查询
const query = "What is the hotel limit for Beijing?";
const queryEmbedding = await getEmbedding(query);

// 向量搜索
const results = await vectorDB.query({
    vector: queryEmbedding,
    topK: 5
});

// 返回相关chunks
```

## 📊 当前关键词映射逻辑

位置: `srv/policy-service.js` 中的 `findRelevantRules()` 函数

关键词字典：
```javascript
const keywords = {
    'hotel': ['accommodation', 'lodging'],
    'flight': ['transportation', 'airfare'],
    'meal': ['food', 'dining', 'restaurant'],
    'tier1': ['beijing', 'shanghai', 'shenzhen'],
    'tier2': ['provincial', 'capital'],
    'tier3': ['city', 'cities']
};
```

评分规则：
- 匹配类别名称: +0.5
- 匹配关键词同义词: +0.2 (每个)
- 匹配threshold金额: +0.3
- 最低阈值: 0.3 (低于此分数的不会创建映射)

## 🛠️ 技术实现

### 后端依赖
- `pdf-parse` - PDF文本提取
- `mammoth` - DOCX文本提取
- `uuid` - 生成唯一ID

### 文档处理流程
1. **上传** → 保存到 PolicyDocument 表
2. **解析** → 根据mimeType选择解析器
3. **分块** → 使用滑动窗口算法
4. **保存** → 存储所有chunks
5. **映射** → 基于关键词或语义相似度

### 支持的文件格式
- ✅ PDF (application/pdf)
- ✅ DOCX (application/vnd.openxmlformats-officedocument.wordprocessingml.document)
- ✅ TXT (text/plain)

## 📝 注意事项

1. **文件大小限制**: 当前设置为10MB，可在Fragment中修改
2. **Chunk大小**: 默认500字符，可根据需要调整
3. **Overlap大小**: 默认50字符，确保上下文连续性
4. **关键词映射**: 当前是简单的字符串匹配，可以扩展为更复杂的NLP或ML模型
5. **向量字段**: 已预留但未使用，等待向量数据库集成

## 🎯 下一步开发建议

1. **集成向量数据库** (Pinecone, Weaviate, Qdrant)
2. **添加语义搜索功能**
3. **改进映射算法** (使用ML模型)
4. **添加文档预览功能**
5. **支持更多文件格式** (Excel, PPT等)
6. **添加批量上传功能**
7. **实现chunk编辑和合并**
8. **添加导出功能** (导出mappings为JSON/CSV)

## 📚 相关文件

- `db/schema.cds` - 数据模型
- `srv/policy-service.cds` - 服务定义
- `srv/policy-service.js` - 业务逻辑
- `srv/policy-service-ui.cds` - UI注解
- `app/policy-management/ext/controller/DocumentUpload.js` - 上传控制器
- `app/policy-management/ext/fragment/UploadDialog.fragment.xml` - 上传对话框

## ✅ 功能清单

- ✅ 文档上传 (PDF, DOCX, TXT)
- ✅ 文档解析和文本提取
- ✅ 自动分块（chunking）
- ✅ Chunk与Rule的关联映射
- ✅ 关键词自动映射
- ✅ 手动映射支持
- ✅ UI集成（上传按钮、文档列表、chunk列表）
- ✅ 向量嵌入字段预留
- ⏳ 向量数据库集成（待实现）
- ⏳ 语义搜索（待实现）

享受使用！🚀
