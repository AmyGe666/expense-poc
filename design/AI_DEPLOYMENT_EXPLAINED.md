# SAP AI Core Deployment 和 Embedding Model 详解

## 📋 目录
1. [什么是 Deployment？](#什么是-deployment)
2. [Embedding Model 的作用](#embedding-model-的作用)
3. [在您项目中的使用](#在您项目中的使用)
4. [完整的数据流](#完整的数据流)
5. [为什么需要 Deployment？](#为什么需要-deployment)
6. [配置和使用](#配置和使用)

---

## 什么是 Deployment？

### 定义

**Deployment（部署）** = 将 AI 模型部署为一个**可调用的 HTTP API 服务**

```
┌─────────────────────────────────────────────────────────────┐
│  AI Launchpad                                               │
│                                                             │
│  1. 选择 Model: text-embedding-ada-002 (OpenAI)           │
│  2. 创建 Deployment                                         │
│  3. 获得 API Endpoint                                       │
│     https://api.ai.xxx/v2/inference/deployments/d201cb7... │
└─────────────────────────────────────────────────────────────┘
                            ↓
                            ↓ (HTTP POST 请求)
                            ↓
                    ┌──────────────┐
                    │  您的应用     │
                    │  CAP Backend │
                    └──────────────┘
```

### 类比理解

就像您在云端租用了一台**"AI 服务器"**：

| 传统服务器 | AI Deployment |
|-----------|---------------|
| 租用虚拟机 | 创建 Deployment |
| 安装软件 | 选择 AI Model |
| 获得 IP 地址 | 获得 API URL |
| SSH 连接 | HTTP API 调用 |
| 运行程序 | 生成 Embeddings |

---

## Embedding Model 的作用

### 什么是 Embedding？

**Embedding** = 将文本转换为数学向量（一串数字），使计算机能够"理解"文本的语义含义。

### 实际例子（来自您的项目）

```javascript
// 输入：规则描述文本
const ruleText = `
Category: Flight
Rule: FLIGHT_DOMESTIC
Description: Domestic flight expenses should not exceed $1500 per trip.
Maximum reimbursement for economy class tickets within the country.
`;

// ↓↓↓ 调用 Embedding Model ↓↓↓

const embedding = await genAIService.generateEmbedding(ruleText);

// 输出：1536 维向量
[
  0.023041,      // 维度 1
  -0.041233,     // 维度 2
  0.018756,      // 维度 3
  -0.009821,     // 维度 4
  0.031445,      // 维度 5
  ...            // 共 1536 个数字
  -0.015678      // 维度 1536
]
```

### 为什么需要转换为向量？

因为计算机可以用向量进行**数学计算**来判断文本的相似度：

```javascript
// 两个规则描述
Rule 1: "Domestic flight expenses should not exceed $1500"
Rule 2: "International flight expenses should not exceed $3000"
Rule 3: "Hotel accommodation expenses for business trips"

// 转换为向量后，可以计算相似度
Similarity(Rule1, Rule2) = 0.85 = 85%  ← 很相似（都是关于 flight）
Similarity(Rule1, Rule3) = 0.23 = 23%  ← 不太相似（一个 flight，一个 hotel）
```

---

## 在您项目中的使用

### 1. 配置（mta.yaml）

```yaml
resources:
  - name: expense-management-aicore
    type: org.cloudfoundry.existing-service
    parameters:
      service-name: sapai-core-dev
    properties:
      # ⭐ 这就是您在 AI Launchpad 创建的 Deployment URL
      deployment-url: https://api.ai.intprod-eu12.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d201cb74ed940ff1
      resource-group: default

modules:
  - name: expense-management-srv
    requires:
      - name: expense-management-aicore
        properties:
          # ⭐ 将 Deployment URL 注入到环境变量
          EMBEDDING_DEPLOYMENT_URL: ~{deployment-url}
          AI_RESOURCE_GROUP: ~{resource-group}
```

### 2. 使用（srv/lib/genai-service.js）

```javascript
class GenAIService {
    async generateEmbedding(text) {
        // 1. 获取 Deployment URL（来自环境变量）
        const deployment = process.env.EMBEDDING_DEPLOYMENT_URL;
        // https://api.ai.xxx/v2/inference/deployments/d201cb74ed940ff1

        // 2. 调用 API
        const response = await fetch(
            `${deployment}/embeddings?api-version=2023-05-15`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json',
                    'AI-Resource-Group': 'default'
                },
                body: JSON.stringify({
                    input: text  // ← 您的文本
                })
            }
        );

        // 3. 返回 Embedding 向量
        const data = await response.json();
        return data.data[0].embedding;  // [0.023, -0.041, ...]
    }
}
```

### 3. 实际应用场景

#### 场景 1：为规则生成 Embeddings

```javascript
// srv/policy-service.js

this.on('generatePolicyRuleEmbeddings', async (req) => {
    const { policyID } = req.data;

    // 1. 获取所有规则
    const rules = await SELECT.from(PolicyRule)
        .where({ policy_ID: policyID });

    for (const rule of rules) {
        // 2. 组合文本
        const textToEmbed = `
            Category: ${rule.category}
            Rule: ${rule.ruleID}
            Description: ${rule.description}
        `;

        // 3. 调用 Deployment 生成 Embedding ⭐
        const embedding = await genAIService.generateEmbedding(textToEmbed);
        //                                    ↑
        //                      调用您在 AI Launchpad 创建的 Deployment

        // 4. 存储到 HANA 数据库
        const buffer = Buffer.from(new Float32Array(embedding).buffer);
        await UPDATE(PolicyRule)
            .set({
                embedding: buffer,  // 存储为 REAL_VECTOR
                embeddingGenerated: true,
                embeddingTimestamp: new Date().toISOString()
            })
            .where({ ID: rule.ID });
    }
});
```

#### 场景 2：文档 Chunk 的 Embeddings

```javascript
// 为文档片段生成 embeddings
this.on('generateChunkEmbeddings', async (req) => {
    const chunks = await SELECT.from(DocumentChunk)
        .where({ document_ID: req.data.documentID });

    for (const chunk of chunks) {
        // 调用 Deployment ⭐
        const embedding = await genAIService.generateEmbedding(chunk.content);

        // 存储
        await UPDATE(DocumentChunk)
            .set({ embedding: Buffer.from(new Float32Array(embedding).buffer) })
            .where({ ID: chunk.ID });
    }
});
```

---

## 完整的数据流

### 端到端流程

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1. 用户操作                                                           │
│    点击 "Generate Rule Embeddings" 按钮                               │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 2. 前端 (ObjectPageExtension.js)                                     │
│    发送 HTTP POST 到 CAP 后端                                         │
│    URL: /odata/v4/policy/generatePolicyRuleEmbeddings                │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 3. CAP 后端 (policy-service.js)                                      │
│    - 读取所有规则                                                     │
│    - 为每个规则组合文本                                               │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 4. GenAI Service (genai-service.js)                                  │
│    - 获取 EMBEDDING_DEPLOYMENT_URL 环境变量                           │
│    - 获取 OAuth Token                                                 │
│    - 调用 AI Core Deployment API ⭐                                   │
│      POST https://api.ai.xxx/v2/inference/deployments/d201cb7.../    │
│           embeddings?api-version=2023-05-15                          │
│      Body: { "input": "Category: Flight\nRule: FLIGHT_DOMESTIC..." } │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 5. SAP AI Core (您的 Deployment)                                     │
│    - 接收请求                                                         │
│    - 转发到 OpenAI text-embedding-ada-002 模型                        │
│    - 生成 1536 维向量                                                 │
│    - 返回：{ "data": [{ "embedding": [0.023, -0.041, ...] }] }      │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 6. CAP 后端 (policy-service.js)                                      │
│    - 接收 Embedding 向量                                              │
│    - 转换为 Buffer                                                    │
│    - 存储到 HANA REAL_VECTOR 列                                       │
│      UPDATE PolicyRule SET embedding = Buffer(...), ...              │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 7. HANA Cloud Database                                               │
│    - 存储向量数据                                                     │
│    - 可以使用 COSINE_SIMILARITY() 函数查询相似度                      │
└──────────────────────────────────────────────────────────────────────┘
```

### 向量搜索流程（使用存储的 Embeddings）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1. 用户上传文档                                                       │
│    - 文档被分割成 Chunks                                              │
│    - 每个 Chunk 生成 Embedding（调用 Deployment）                     │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 2. 用户点击 "Auto Map All Chunks (Vector)"                           │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 3. 向量搜索 (vector-search.js)                                       │
│    - 读取 Chunk Embedding 从数据库                                    │
│    - 使用 HANA COSINE_SIMILARITY() 函数                              │
│      SELECT ruleID, category,                                        │
│             COSINE_SIMILARITY(                                       │
│                 rule.embedding,        ← 规则的向量                  │
│                 TO_REAL_VECTOR('[0.023, -0.041, ...]')  ← Chunk向量 │
│             ) as similarity                                          │
│      FROM PolicyRule                                                 │
│      ORDER BY similarity DESC                                        │
└────────────────┬─────────────────────────────────────────────────────┘
                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│ 4. 创建映射                                                           │
│    - Chunk 0 → [FLIGHT_DOMESTIC (85%), HOTEL (65%), ...]            │
│    - Chunk 1 → [FLIGHT_INTERNATIONAL (92%), ...]                    │
│    - 存储到 ChunkRuleMapping 表                                       │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 为什么需要 Deployment？

### 问题：为什么不直接调用 OpenAI API？

您可能会问：既然用的是 OpenAI 的模型，为什么不直接调用 OpenAI API？

```javascript
// ❌ 直接调用 OpenAI（不推荐）
const response = await fetch('https://api.openai.com/v1/embeddings', {
    headers: {
        'Authorization': 'Bearer sk-...'  // OpenAI API Key
    },
    body: JSON.stringify({
        model: 'text-embedding-ada-002',
        input: text
    })
});
```

### 答案：通过 SAP AI Core Deployment 的优势

| 方面 | 直接调用 OpenAI | 通过 SAP AI Core |
|------|----------------|------------------|
| **安全性** | ❌ 需要暴露 API Key | ✅ 使用 OAuth 2.0 |
| **企业集成** | ❌ 需要额外配置 | ✅ 与 SAP BTP 深度集成 |
| **合规性** | ❌ 数据可能离开 SAP 环境 | ✅ 符合企业数据治理 |
| **计费管理** | ❌ 独立计费 | ✅ 统一到 SAP BTP 账单 |
| **监控日志** | ❌ 需要自建 | ✅ AI Launchpad 提供 |
| **模型切换** | ❌ 需要修改代码 | ✅ 在 Launchpad 切换 |
| **多租户** | ❌ 复杂 | ✅ 原生支持 |

### SAP AI Core Deployment 的核心价值

```
┌─────────────────────────────────────────────────────────────┐
│  SAP AI Core = 企业级 AI 管理平台                           │
│                                                             │
│  1. 统一 API Gateway（所有 AI 模型通过统一接口调用）        │
│  2. 安全认证（OAuth 2.0，不需要暴露 API Key）              │
│  3. 使用监控（AI Launchpad 可查看所有调用）                 │
│  4. 成本管理（按 Resource Group 分组计费）                  │
│  5. 版本管理（可以部署多个模型版本）                        │
│  6. A/B 测试（不同 Deployment 可以对比效果）               │
└─────────────────────────────────────────────────────────────┘
```

---

## 配置和使用

### 1. 在 AI Launchpad 创建 Deployment

```
步骤 1: 登录 AI Launchpad
    https://your-ai-launchpad-url.com

步骤 2: 选择 Resource Group
    - 通常选择 "default"
    - 或创建新的 Resource Group 用于成本追踪

步骤 3: 创建 Deployment
    - Model: text-embedding-ada-002
    - Name: expense-embeddings-prod
    - Version: latest

步骤 4: 获取 Deployment URL
    ✅ https://api.ai.xxx/v2/inference/deployments/d201cb74ed940ff1
       ↑
       复制这个 URL 到 mta.yaml
```

### 2. 配置环境变量

```yaml
# mta.yaml
resources:
  - name: expense-management-aicore
    properties:
      deployment-url: https://api.ai.xxx/v2/inference/deployments/d201cb74ed940ff1
      #                                                          ↑
      #                                    您在 AI Launchpad 获得的 Deployment ID
```

### 3. 在代码中使用

```javascript
// srv/lib/genai-service.js

// 自动从环境变量读取
const deploymentUrl = process.env.EMBEDDING_DEPLOYMENT_URL;

// 调用 API
const response = await fetch(
    `${deploymentUrl}/embeddings?api-version=2023-05-15`,
    {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'AI-Resource-Group': 'default'
        },
        body: JSON.stringify({ input: text })
    }
);
```

### 4. 验证配置

```bash
# 检查环境变量是否正确设置
cf env expense-management-srv | grep EMBEDDING

# 输出应该包含：
# EMBEDDING_DEPLOYMENT_URL: https://api.ai.xxx/v2/inference/deployments/d201cb7...
# AI_RESOURCE_GROUP: default
```

---

## 总结

### 核心概念

1. **Deployment** = AI 模型的**运行实例** + **HTTP API 端点**
2. **Embedding Model** = 将文本转换为**数学向量**的 AI 模型
3. **Deployment URL** = 您的应用调用 AI 服务的**入口地址**

### 在您项目中的角色

```
Rule/Chunk Text (文本)
    ↓
Deployment API (您在 AI Launchpad 创建的)
    ↓
Embedding Vector (向量)
    ↓
HANA REAL_VECTOR Storage (数据库)
    ↓
COSINE_SIMILARITY() (向量搜索)
    ↓
Rule Mapping (智能匹配)
```

### 类比

| 真实世界 | AI Deployment |
|---------|--------------|
| 🏪 商店 | Deployment |
| 🤖 店员 | Embedding Model |
| 📍 地址 | Deployment URL |
| 🛒 购物 | API 调用 |
| 📦 商品 | Embedding Vector |

当您需要生成 Embedding 时，就像去商店购物：
1. 找到商店地址（Deployment URL）
2. 告诉店员您的需求（发送文本）
3. 店员处理后给您商品（返回向量）

---

**关键要点**：

✅ Deployment = 让 AI 模型可以通过 HTTP API 调用
✅ Embedding Model = 将文本转换为计算机能理解的向量
✅ 您的项目使用 Deployment 来生成规则和文档的向量表示
✅ 这些向量存储在 HANA 数据库中用于语义搜索

**文档版本**: 1.0
**最后更新**: 2026-04-12
**相关文档**: HANA_VECTOR_EMBEDDING_GUIDE.md

 🎯 简单总结：                                                                                                                                                                                
   
  您在 AI Launchpad 创建的 Deployment 的作用：                                                                                                                                                 
                                                                                                                                                                                  
  就像在云端租用了一个"AI翻译服务器"，专门负责把文字转换成数字向量。

  实际运作流程：

  您的规则文本："Domestic flight should not exceed $1500"
             ↓
       调用 Deployment API
             ↓
      OpenAI Embedding Model 处理
             ↓
      返回向量：[0.023, -0.041, 0.018, ...]（1536个数字）
             ↓
      存储到 HANA 数据库
             ↓
      可以用来做相似度搜索

  为什么需要这个 Deployment？

  1. 把文字变成数字 - 计算机只懂数字，不懂语义
  2. 让相似的内容有相似的数字 - 这样就可以计算"相似度"
  3. 企业级安全 - 不需要暴露 OpenAI API Key
  4. 统一管理 - 所有 AI 调用都在 SAP AI Launchpad 监控

  具体例子（您的项目）：

  场景 1：生成规则的 Embeddings
  规则1: "Domestic flight max $1500"  →  [0.02, -0.04, 0.01, ...]
  规则2: "International flight max $3000"  →  [0.03, -0.03, 0.02, ...]
  规则3: "Hotel accommodation expenses"  →  [-0.01, 0.05, -0.02, ...]

  场景 2：文档匹配规则
  文档片段: "This section covers flight reimbursement limits"
      ↓ 生成 Embedding
  向量: [0.025, -0.038, 0.015, ...]
      ↓ 与所有规则比较相似度
  结果:
    - 规则1 (Flight Domestic): 85% 相似 ✅
    - 规则2 (Flight International): 78% 相似 ✅
    - 规则3 (Hotel): 15% 相似 ❌

  您的 Deployment URL：

  https://api.ai.intprod-eu12.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d201cb74ed940ff1
                                                                                                ↑
                                                                                     这个 ID 是您的专属"服务器地址"

  在项目中的使用：

  每次需要生成 Embedding 时（比如上传文档、创建规则），您的应用就会：
  1. 发送文本到这个 Deployment URL
  2. Deployment 调用 OpenAI 模型处理
  3. 返回 1536 个数字的向量
  4. 存储到 HANA 数据库的 REAL_VECTOR 列

  这就是为什么今天能够成功做 Rule Mapping - 因为有了这些向量，才能计算相似度！

