# SAP HANA Cloud Vector Engine & Embedding 实战指南

## 📋 目录
1. [概述](#概述)
2. [技术架构](#技术架构)
3. [数据库设计](#数据库设计)
4. [关键问题与解决方案](#关键问题与解决方案)
5. [最佳实践](#最佳实践)
6. [调试方法](#调试方法)
7. [常见错误](#常见错误)
8. [性能优化](#性能优化)

---

## 概述

本文档基于实际项目经验，总结了在 SAP CAP + HANA Cloud 环境中使用向量数据库（Vector Engine）和文本嵌入（Embeddings）的完整方案。

### 使用场景
- **智能文档检索**：基于语义相似度匹配文档片段
- **规则映射**：自动将文档内容映射到业务规则
- **语义搜索**：基于向量相似度的搜索引擎
- **推荐系统**：基于内容相似度的推荐

### 技术栈
- **数据库**：SAP HANA Cloud with Vector Engine
- **应用框架**：SAP Cloud Application Programming (CAP) Model
- **向量模型**：OpenAI text-embedding-ada-002 (1536 dimensions)
- **后端**：Node.js + @sap/cds
- **前端**：SAPUI5

---

## 技术架构

### 整体流程图

```
┌─────────────────┐
│  Policy Document│
│   (PDF/Text)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Text Chunking  │ ─── Split into overlapping chunks
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Generate        │
│ Embeddings      │ ─── OpenAI text-embedding-ada-002
│ (1536 dims)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  HANA Cloud     │
│  REAL_VECTOR    │ ─── Store as binary vector
│  Storage        │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Vector Search   │
│ COSINE_         │ ─── Find similar rules/chunks
│ SIMILARITY()    │
└─────────────────┘
```

---

## 数据库设计

### 1. Schema Definition (CDS)

```cds
// db/schema.cds

namespace expense.management;

using {
    cuid,
    managed
} from '@sap/cds/common';

/**
 * Policy Rule with Vector Embedding
 */
entity PolicyRule : cuid, managed {
    ruleID              : String(20) @mandatory;
    category            : String(50);
    description         : LargeString;

    // Vector embedding fields
    embedding           : LargeBinary;              // HANA REAL_VECTOR storage
    embeddingGenerated  : Boolean default false;
    embeddingTimestamp  : DateTime;
    embeddingModel      : String default 'text-embedding-ada-002';
    embeddingDimensions : Integer default 1536;

    policy              : Association to ExpensePolicy;
}

/**
 * Document Chunk with Vector Embedding
 */
entity DocumentChunk : cuid, managed {
    chunkIndex         : Integer @mandatory;
    content            : LargeString;
    contentLength      : Integer;

    // Vector embedding fields
    embedding          : LargeBinary;              // HANA REAL_VECTOR storage
    embeddingGenerated : Boolean default false;
    embeddingTimestamp : DateTime;
    embeddingModel     : String default 'text-embedding-ada-002';

    document           : Association to PolicyDocument;
    policy             : Association to ExpensePolicy;
    ruleMappings       : Association to many ChunkRuleMapping on ruleMappings.chunk = $self;
}

/**
 * Mapping between chunks and rules with similarity score
 */
entity ChunkRuleMapping : cuid, managed {
    chunk            : Association to DocumentChunk;
    rule             : Association to PolicyRule;
    similarityScore  : Decimal(5, 4);  // e.g., 0.8532 = 85.32%
    mappingMethod    : String enum {
        MANUAL = 'M';
        KEYWORD = 'K';
        VECTOR = 'V';
    } default 'V';
    policy           : Association to ExpensePolicy;
}
```

### 2. HANA Index Definition

```sql
-- db/RULE_VECTOR_IDX.hdbindex

INDEX "RULE_VECTOR_IDX"
ON "EXPENSE_MANAGEMENT_POLICYRULE" ("embedding")
COSINE;
```

```sql
-- db/CHUNK_VECTOR_IDX.hdbindex

INDEX "CHUNK_VECTOR_IDX"
ON "EXPENSE_MANAGEMENT_DOCUMENTCHUNK" ("embedding")
COSINE;
```

**关键要点**：
- ✅ 使用 `LargeBinary` 类型存储 HANA 的 `REAL_VECTOR`
- ✅ 创建 COSINE 索引以加速向量搜索
- ✅ 记录 embedding 生成时间戳和模型信息

---

## 关键问题与解决方案

### 问题 1: HANA 返回大写字段名 ⚠️

**现象**：
```javascript
// 原始代码
const rule = results[0];
console.log(rule.ruleID);  // undefined
console.log(rule.similarity);  // undefined
```

**根本原因**：
当使用 `cds.run()` 执行原生 SQL 时，HANA 返回的字段名是**全大写**（`RULEID`, `SIMILARITY`），而不是 camelCase。

**解决方案**：
```javascript
// ✅ 正确的字段访问方式
allResults.forEach((rule, idx) => {
    // 同时支持大写和小写
    const ruleID = rule.RULEID || rule.ruleID;
    const category = rule.CATEGORY || rule.category;
    const similarity = rule.SIMILARITY !== undefined ? rule.SIMILARITY : rule.similarity;

    console.log(`${idx + 1}. ${ruleID} (${category}): ${(similarity * 100).toFixed(2)}%`);
});

// 规范化结果
const results = allResults.map(r => ({
    ...r,
    ruleID: r.RULEID || r.ruleID,
    category: r.CATEGORY || r.category,
    description: r.DESCRIPTION || r.description,
    similarity: r.SIMILARITY !== undefined ? r.SIMILARITY : r.similarity
}));
```

---

### 问题 2: Buffer 到 Float32Array 转换 ⚠️

**现象**：
```
Error: start offset of Float32Array should be a multiple of 4
Error: The vectors have different dimensions. First: 1536, Second: 1537
```

**根本原因**：
1. Buffer 的 byteOffset 可能不是 4 的倍数，导致对齐问题
2. 直接使用 `embedding.length / 4` 可能读取多余的字节

**解决方案**：
```javascript
// ✅ 正确的 Buffer 转换方式
function bufferToFloat32Array(buffer, expectedDimensions = 1536) {
    // Step 1: 创建对齐的 Buffer 副本
    const alignedBuffer = Buffer.from(buffer);

    // Step 2: 计算期望的字节数和实际字节数
    const expectedBytes = expectedDimensions * 4;  // 1536 * 4 = 6144 bytes
    const actualBytes = alignedBuffer.length;

    // Step 3: 使用较小的值，避免读取过多
    const bytesToUse = Math.min(actualBytes, expectedBytes);
    const floatCount = Math.floor(bytesToUse / 4);

    // Step 4: 安全地创建 Float32Array
    const floatArray = new Float32Array(
        alignedBuffer.buffer,
        alignedBuffer.byteOffset,
        floatCount
    );

    // Step 5: 转换为普通数组并确保维度正确
    let embedding = Array.from(floatArray);

    // Step 6: 确保精确维度（截断或填充）
    if (embedding.length > expectedDimensions) {
        embedding = embedding.slice(0, expectedDimensions);
    } else if (embedding.length < expectedDimensions) {
        // 填充零（通常不应该发生）
        embedding = embedding.concat(new Array(expectedDimensions - embedding.length).fill(0));
    }

    return embedding;
}

// 使用示例
const chunksWithEmbeddings = chunks.map(chunk => {
    let embedding = chunk.EMBEDDING;

    if (Buffer.isBuffer(embedding)) {
        embedding = bufferToFloat32Array(embedding, 1536);
    }

    return {
        ...chunk,
        embedding: embedding
    };
});
```

---

### 问题 3: TO_REAL_VECTOR 格式要求 ⚠️

**现象**：
```
Error: Invalid vector format: Expected '[', but reached the end at position 1
Error: Cannot bind parameter(0)
```

**根本原因**：
HANA 的 `TO_REAL_VECTOR()` 函数要求输入为 **JSON 字符串格式** `'[0.1, 0.2, ...]'`，而不是 JavaScript 数组。

**HANA 官方文档示例**：
```sql
-- ✅ 正确格式
SELECT TO_REAL_VECTOR('[1,2,3]') FROM DUMMY;
SELECT TO_REAL_VECTOR(x'030000000000803F0000004000004040') FROM DUMMY;  -- Binary
SELECT TO_REAL_VECTOR(ARRAY(1,2,3)) FROM DUMMY;
```

**解决方案**：
```javascript
// ✅ 正确的转换方式
function prepareEmbeddingForHANA(embedding) {
    // 如果是数组，转换为 JSON 字符串
    const embeddingStr = Array.isArray(embedding)
        ? JSON.stringify(embedding)  // '[0.1, 0.2, 0.3, ...]'
        : embedding;

    return embeddingStr;
}

// 在 SQL 查询中使用
const embeddingStr = prepareEmbeddingForHANA(chunkEmbedding);

const query = `
    SELECT
        ID,
        ruleID,
        category,
        COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) as similarity
    FROM expense_management_PolicyRule
    WHERE policy_ID = ?
      AND embedding IS NOT NULL
    ORDER BY similarity DESC
`;

const results = await cds.run(query, [
    embeddingStr,  // ← JSON 字符串格式
    policyID
]);
```

---

### 问题 4: 前端覆盖后端默认值 ⚠️⚠️

**现象**：
即使修改了后端代码的 threshold 默认值为 0.01，日志中仍显示 "similarity > 30%"。

**根本原因**：
前端代码在调用 API 时**硬编码了 threshold 参数**，覆盖了后端的默认值。

**问题代码**：
```javascript
// app/policy-management/webapp/ext/ObjectPageExtension.js

// ❌ 错误：前端硬编码 threshold
fetch(url, {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json'
    },
    body: JSON.stringify({
        policyID: oExtension._currentPolicyID,
        topK: 5,
        threshold: 0.3  // ← 硬编码！覆盖后端默认值
    })
})
```

**解决方案**：
```javascript
// ✅ 方案 1: 前端不传 threshold，使用后端默认值
body: JSON.stringify({
    policyID: oExtension._currentPolicyID,
    topK: 5
    // threshold 由后端决定
})

// ✅ 方案 2: 前端提供配置界面让用户选择
body: JSON.stringify({
    policyID: oExtension._currentPolicyID,
    topK: 5,
    threshold: this._getUserSelectedThreshold() || 0.01
})

// ✅ 方案 3: 如果用于测试，明确注释
body: JSON.stringify({
    policyID: oExtension._currentPolicyID,
    topK: 5,
    threshold: 0.01  // FOR TESTING: 1% similarity threshold
})
```

**经验教训**：
- 🔍 当后端修改不生效时，**一定要检查前端是否覆盖了参数**
- 📝 API 参数应该有清晰的优先级：前端显式传值 > 后端默认值
- 🧪 测试时要同时检查前端和后端的日志

---

### 问题 5: 相似度阈值设置

**现象**：
使用 70% 相似度阈值时，找不到任何匹配的规则（0 mappings）。

**分析**：
实际的向量相似度通常**远低于预期**：
- 完全相同的文本：~99%
- 非常相似的文本：~80-90%
- 相关但不同的文本：~50-70%
- 语义相关但表述不同：**1-30%** ← 大多数实际场景

**解决方案**：
```javascript
// 不同场景的推荐阈值

// 1. 严格匹配（精确相同）
const THRESHOLD_STRICT = 0.9;  // 90%

// 2. 高相似度（非常相关）
const THRESHOLD_HIGH = 0.7;    // 70%

// 3. 中等相似度（语义相关）
const THRESHOLD_MEDIUM = 0.5;  // 50%

// 4. 宽松匹配（可能相关）
const THRESHOLD_LOW = 0.3;     // 30%

// 5. 测试/调试
const THRESHOLD_DEBUG = 0.01;  // 1%

// 根据业务场景选择
async function autoMapChunks(policyID, scenario = 'production') {
    const thresholds = {
        'production': 0.5,   // 生产环境：中等相似度
        'testing': 0.01,     // 测试环境：超低阈值
        'strict': 0.8        // 严格模式：高相似度
    };

    const threshold = thresholds[scenario] || 0.5;

    return await this.findSimilarRules(
        embedding,
        policyID,
        topK = 5,
        threshold
    );
}
```

**调试策略**：
```javascript
// 1. 首先查看所有相似度分数（无阈值）
const debugQuery = `
    SELECT
        ID,
        ruleID,
        category,
        COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) as similarity
    FROM expense_management_PolicyRule
    WHERE policy_ID = ?
      AND embedding IS NOT NULL
    ORDER BY similarity DESC
`;

const allResults = await cds.run(debugQuery, [embeddingStr, policyID]);

console.log('\n📊 All similarity scores:');
allResults.forEach((rule, idx) => {
    const similarity = rule.SIMILARITY;
    console.log(`  ${idx + 1}. ${rule.RULEID}: ${(similarity * 100).toFixed(2)}%`);
});

// 2. 基于实际分布设置阈值
const scores = allResults.map(r => r.SIMILARITY);
const maxScore = Math.max(...scores);
const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;

console.log(`Max similarity: ${(maxScore * 100).toFixed(2)}%`);
console.log(`Avg similarity: ${(avgScore * 100).toFixed(2)}%`);

// 3. 使用动态阈值
const dynamicThreshold = avgScore * 0.5;  // 平均值的50%
console.log(`Recommended threshold: ${(dynamicThreshold * 100).toFixed(2)}%`);
```

---

## 最佳实践

### 1. Embedding 生成

```javascript
// srv/lib/genai-service.js

const { GoogleGenerativeAI } = require("@google/generative-ai");

class GenAIService {
    constructor() {
        this.genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);
    }

    /**
     * Generate text embedding
     * @param {string} text - Input text
     * @returns {Promise<number[]>} - 1536-dimensional embedding
     */
    async generateEmbedding(text) {
        try {
            // 1. 文本预处理
            const cleanText = this.preprocessText(text);

            // 2. 调用 embedding API
            const model = this.genAI.getGenerativeModel({
                model: "text-embedding-004"
            });

            const result = await model.embedContent(cleanText);
            const embedding = result.embedding.values;

            // 3. 验证维度
            if (embedding.length !== 1536) {
                throw new Error(`Invalid embedding dimensions: ${embedding.length}`);
            }

            // 4. 验证数值范围
            const isValid = embedding.every(v =>
                typeof v === 'number' && !isNaN(v) && isFinite(v)
            );

            if (!isValid) {
                throw new Error('Invalid embedding values detected');
            }

            return embedding;

        } catch (error) {
            console.error('Embedding generation error:', error);
            throw error;
        }
    }

    /**
     * 文本预处理
     */
    preprocessText(text) {
        if (!text || typeof text !== 'string') {
            throw new Error('Invalid text input');
        }

        return text
            .trim()
            .replace(/\s+/g, ' ')           // 规范化空白符
            .replace(/[\x00-\x1F\x7F]/g, '') // 移除控制字符
            .substring(0, 8000);            // 限制长度（API 限制）
    }

    /**
     * 批量生成 embeddings（节省 API 调用）
     */
    async generateBatchEmbeddings(texts) {
        const embeddings = [];

        // 分批处理（避免 API 限制）
        const BATCH_SIZE = 10;
        for (let i = 0; i < texts.length; i += BATCH_SIZE) {
            const batch = texts.slice(i, i + BATCH_SIZE);

            const batchResults = await Promise.all(
                batch.map(text => this.generateEmbedding(text))
            );

            embeddings.push(...batchResults);

            // 避免 API 速率限制
            if (i + BATCH_SIZE < texts.length) {
                await this.sleep(1000);
            }
        }

        return embeddings;
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = new GenAIService();
```

### 2. 向量搜索服务

```javascript
// srv/lib/vector-search.js

const cds = require('@sap/cds');

class VectorSearchService {
    /**
     * 查找相似规则
     */
    async findSimilarRules(chunkEmbedding, policyID, topK = 5, threshold = 0.01) {
        try {
            // 1. 准备 embedding
            const embeddingStr = Array.isArray(chunkEmbedding)
                ? JSON.stringify(chunkEmbedding)
                : chunkEmbedding;

            // 2. 执行向量搜索
            const query = `
                SELECT
                    ID,
                    ruleID,
                    category,
                    description,
                    COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) as similarity
                FROM expense_management_PolicyRule
                WHERE policy_ID = ?
                  AND embedding IS NOT NULL
                ORDER BY similarity DESC
            `;

            const allResults = await cds.run(query, [embeddingStr, policyID]);

            // 3. 调试日志
            console.log(`\n📊 Vector search returned ${allResults.length} results`);
            allResults.slice(0, 5).forEach((rule, idx) => {
                const similarity = rule.SIMILARITY || rule.similarity;
                console.log(`  ${idx + 1}. ${rule.RULEID}: ${(similarity * 100).toFixed(2)}%`);
            });

            // 4. 规范化字段名并应用阈值
            const results = allResults
                .map(r => ({
                    ...r,
                    ruleID: r.RULEID || r.ruleID,
                    category: r.CATEGORY || r.category,
                    description: r.DESCRIPTION || r.description,
                    similarity: r.SIMILARITY !== undefined ? r.SIMILARITY : r.similarity
                }))
                .filter(r => r.similarity > threshold)
                .slice(0, topK);

            console.log(`✅ Found ${results.length} rules with similarity > ${(threshold * 100).toFixed(0)}%`);

            return results;

        } catch (error) {
            console.error('Vector search error:', error);
            throw new Error(`Vector search failed: ${error.message}`);
        }
    }

    /**
     * 批量搜索：为多个 chunks 查找相似规则
     */
    async batchFindSimilarRules(chunks, policyID, topK = 3, threshold = 0.01) {
        const results = {};

        for (const chunk of chunks) {
            if (!chunk.embedding) {
                console.log(`⚠️  Skipping chunk ${chunk.ID} - no embedding`);
                continue;
            }

            try {
                const similarRules = await this.findSimilarRules(
                    chunk.embedding,
                    policyID,
                    topK,
                    threshold
                );

                results[chunk.ID] = similarRules;

                console.log(`Chunk ${chunk.chunkIndex}: Found ${similarRules.length} similar rules`);

            } catch (error) {
                console.error(`❌ Error processing chunk ${chunk.ID}:`, error);
                results[chunk.ID] = [];
            }
        }

        return results;
    }
}

module.exports = new VectorSearchService();
```

### 3. 完整的 Action 实现

```javascript
// srv/policy-service.js

const cds = require('@sap/cds');
const genAIService = require('./lib/genai-service');
const vectorSearch = require('./lib/vector-search');

module.exports = cds.service.impl(async function () {
    const { PolicyRule, DocumentChunk, ChunkRuleMapping } = this.entities;

    /**
     * 为所有规则生成 embeddings
     */
    this.on('generatePolicyRuleEmbeddings', async (req) => {
        const { policyID } = req.data;

        try {
            // 1. 获取所有规则
            const rules = await SELECT.from(PolicyRule)
                .where({ policy_ID: policyID });

            console.log(`\n🔄 Generating embeddings for ${rules.length} rules...`);

            let successCount = 0;

            // 2. 为每个规则生成 embedding
            for (const rule of rules) {
                try {
                    // 构建嵌入文本（组合多个字段）
                    const textToEmbed = [
                        `Category: ${rule.category}`,
                        `Rule: ${rule.ruleID}`,
                        `Description: ${rule.description}`
                    ].join('\n');

                    // 生成 embedding
                    const embedding = await genAIService.generateEmbedding(textToEmbed);

                    // 转换为 Buffer（HANA LargeBinary）
                    const buffer = Buffer.from(new Float32Array(embedding).buffer);

                    // 更新数据库
                    await UPDATE(PolicyRule)
                        .set({
                            embedding: buffer,
                            embeddingGenerated: true,
                            embeddingTimestamp: new Date().toISOString(),
                            embeddingModel: 'text-embedding-ada-002',
                            embeddingDimensions: 1536
                        })
                        .where({ ID: rule.ID });

                    successCount++;
                    console.log(`  ✅ ${rule.ruleID} - embedding generated`);

                } catch (error) {
                    console.error(`  ❌ ${rule.ruleID} - failed:`, error.message);
                }
            }

            console.log(`\n✅ Successfully generated ${successCount}/${rules.length} embeddings`);

            return {
                policyID,
                processedCount: rules.length,
                successCount,
                message: `Generated embeddings for ${successCount} rules`
            };

        } catch (error) {
            console.error('Error generating rule embeddings:', error);
            return req.error(500, `Failed: ${error.message}`);
        }
    });

    /**
     * 向量匹配：为所有 chunks 自动映射规则
     */
    this.on('autoMapAllChunksVector', async (req) => {
        const { policyID, topK = 3, threshold = 0.01 } = req.data;

        try {
            console.log(`\n🔍 Starting vector-based rule mapping for policy ${policyID}`);
            console.log(`   Parameters: topK=${topK}, threshold=${(threshold * 100).toFixed(0)}%`);

            // 1. 获取所有 chunks（带 embeddings）
            const chunksQuery = `
                SELECT
                    "ID",
                    "chunkIndex",
                    "content",
                    "embedding"
                FROM "EXPENSE_MANAGEMENT_DOCUMENTCHUNK"
                WHERE "policy_ID" = ?
                  AND "embeddingGenerated" = TRUE
                ORDER BY "chunkIndex"
            `;

            const chunks = await cds.run(chunksQuery, [policyID]);

            console.log(`   Found ${chunks.length} chunks with embeddings`);

            if (chunks.length === 0) {
                return {
                    policyID,
                    processedChunks: 0,
                    totalMappings: 0,
                    avgSimilarity: 0,
                    message: 'No chunks with embeddings found'
                };
            }

            // 2. 转换 Buffer embeddings
            const chunksWithEmbeddings = chunks.map(chunk => {
                let embedding = chunk.EMBEDDING;

                if (Buffer.isBuffer(embedding)) {
                    const alignedBuffer = Buffer.from(embedding);
                    const expectedBytes = 1536 * 4;
                    const actualBytes = alignedBuffer.length;
                    const bytesToUse = Math.min(actualBytes, expectedBytes);
                    const floatCount = Math.floor(bytesToUse / 4);

                    const floatArray = new Float32Array(
                        alignedBuffer.buffer,
                        alignedBuffer.byteOffset,
                        floatCount
                    );
                    embedding = Array.from(floatArray);

                    // 确保精确 1536 维
                    if (embedding.length > 1536) {
                        embedding = embedding.slice(0, 1536);
                    }
                }

                return {
                    ...chunk,
                    embedding: embedding
                };
            });

            // 3. 批量向量搜索
            const searchResults = await vectorSearch.batchFindSimilarRules(
                chunksWithEmbeddings,
                policyID,
                topK,
                threshold
            );

            // 4. 删除旧的映射
            await DELETE.from(ChunkRuleMapping).where({ policy_ID: policyID });

            // 5. 创建新的映射
            let totalMappings = 0;
            let totalSimilarity = 0;

            for (const chunkID in searchResults) {
                const similarRules = searchResults[chunkID];

                for (const rule of similarRules) {
                    await INSERT.into(ChunkRuleMapping).entries({
                        chunk_ID: chunkID,
                        rule_ID: rule.ID || rule.id,
                        policy_ID: policyID,
                        similarityScore: rule.similarity,
                        mappingMethod: 'V'  // Vector-based
                    });

                    totalMappings++;
                    totalSimilarity += rule.similarity;
                }
            }

            const avgSimilarity = totalMappings > 0
                ? totalSimilarity / totalMappings
                : 0;

            console.log(`\n✅ Mapping completed:`);
            console.log(`   - Processed chunks: ${chunks.length}`);
            console.log(`   - Total mappings: ${totalMappings}`);
            console.log(`   - Average similarity: ${(avgSimilarity * 100).toFixed(2)}%`);

            return {
                policyID,
                processedChunks: chunks.length,
                totalMappings,
                avgSimilarity,
                message: `Created ${totalMappings} mappings with avg similarity ${(avgSimilarity * 100).toFixed(1)}%`
            };

        } catch (error) {
            console.error('Error in vector mapping:', error);
            return req.error(500, `Failed: ${error.message}`);
        }
    });
});
```

---

## 调试方法

### 方法 1: Database Explorer (推荐)

连接到 HANA Cloud Database Explorer：

```sql
-- 1. 查看 embedding 存储状态
SELECT
    "ruleID",
    "category",
    CASE WHEN "embedding" IS NULL THEN 'NULL' ELSE 'EXISTS' END as has_embedding,
    LENGTH("embedding") / 4 as dimensions
FROM "EXPENSE_MANAGEMENT_POLICYRULE"
WHERE "policy_ID" = '<your-policy-id>'
ORDER BY "ruleID";

-- 2. 查看实际的相似度分数（调试）
SELECT
    r."ruleID",
    r."category",
    COSINE_SIMILARITY(
        r."embedding",
        (SELECT "embedding" FROM "EXPENSE_MANAGEMENT_DOCUMENTCHUNK" WHERE "ID" = '<chunk-id>')
    ) as similarity
FROM "EXPENSE_MANAGEMENT_POLICYRULE" r
WHERE r."policy_ID" = '<policy-id>'
  AND r."embedding" IS NOT NULL
ORDER BY similarity DESC;

-- 3. 验证 embedding 数值范围
SELECT
    "ruleID",
    TO_NVARCHAR("embedding") as embedding_sample
FROM "EXPENSE_MANAGEMENT_POLICYRULE"
WHERE "policy_ID" = '<policy-id>'
LIMIT 1;
```

### 方法 2: CAP Debug Action

使用我们创建的 `inspectEmbeddings` action：

```javascript
// 通过 HTTP POST 调用
POST /odata/v4/PolicyService/inspectEmbeddings
Content-Type: application/json

{
    "policyID": "your-policy-id"
}

// 返回示例
{
    "policyID": "...",
    "rules": {
        "count": 10,
        "withEmbeddings": 10,
        "details": [
            {
                "ruleID": "FLIGHT_DOMESTIC",
                "category": "Flight",
                "hasEmbedding": true,
                "dimensions": 1536
            },
            ...
        ]
    },
    "chunks": {
        "count": 5,
        "withEmbeddings": 5,
        "details": [...]
    },
    "sampleEmbedding": {
        "ruleID": "FLIGHT_DOMESTIC",
        "dimensions": 1536,
        "first10": [0.023, -0.041, 0.018, ...]
    }
}
```

### 方法 3: Cloud Foundry Logs

实时查看应用日志：

```bash
# 查看最近日志
cf logs expense-management-srv --recent

# 实时跟踪日志
cf logs expense-management-srv

# 过滤特定内容
cf logs expense-management-srv --recent | grep "similarity"
cf logs expense-management-srv --recent | grep "📊"
```

### 方法 4: 添加详细日志

```javascript
// 在关键位置添加调试日志

console.log('\n=== DEBUG: Vector Search ===');
console.log('Input embedding:', {
    type: typeof embedding,
    isArray: Array.isArray(embedding),
    length: Array.isArray(embedding) ? embedding.length : 'N/A',
    first5: Array.isArray(embedding) ? embedding.slice(0, 5) : 'N/A'
});

console.log('Query parameters:', {
    policyID,
    topK,
    threshold: `${(threshold * 100).toFixed(0)}%`
});

console.log('SQL query:', query);
console.log('SQL parameters:', [embeddingStr.substring(0, 100) + '...', policyID]);

console.log('Raw results:', {
    count: results.length,
    firstResult: results[0] ? {
        keys: Object.keys(results[0]),
        values: results[0]
    } : null
});
```

---

## 常见错误

### 错误 1: "Invalid vector format"

```
Error: Invalid vector format: Expected '[', but reached the end at position 1
```

**原因**：传递了 JavaScript 数组而不是 JSON 字符串

**解决**：
```javascript
// ❌ 错误
const embedding = [0.1, 0.2, 0.3];
await cds.run(query, [embedding, policyID]);

// ✅ 正确
const embeddingStr = JSON.stringify(embedding);
await cds.run(query, [embeddingStr, policyID]);
```

### 错误 2: "Vectors have different dimensions"

```
Error: The vectors passed to COSINE_SIMILARITY have different dimensions.
First: 1536, Second: 1537
```

**原因**：Buffer 转换时读取了额外的字节

**解决**：
```javascript
// ✅ 确保精确维度
const floatCount = Math.floor(bytesToUse / 4);
let embedding = Array.from(new Float32Array(buffer, 0, floatCount));

if (embedding.length > 1536) {
    embedding = embedding.slice(0, 1536);
}
```

### 错误 3: "start offset should be multiple of 4"

```
Error: start offset of Float32Array should be a multiple of 4
```

**原因**：Buffer byteOffset 未对齐

**解决**：
```javascript
// ✅ 创建对齐的副本
const alignedBuffer = Buffer.from(embedding);
const floatArray = new Float32Array(
    alignedBuffer.buffer,
    alignedBuffer.byteOffset,
    floatCount
);
```

### 错误 4: "RULEID is undefined"

```
console.log(rule.RULEID);  // ✅ Works
console.log(rule.ruleID);  // ❌ undefined
```

**原因**：HANA 原生 SQL 返回大写字段名

**解决**：
```javascript
// ✅ 兼容大小写
const ruleID = rule.RULEID || rule.ruleID;
```

### 错误 5: "Cannot read property 'length' of undefined"

```
Error: Cannot read property 'length' of undefined
```

**原因**：embedding 字段为 NULL

**解决**：
```javascript
// ✅ 添加空值检查
if (!chunk.embedding || !Buffer.isBuffer(chunk.embedding)) {
    console.log(`Skipping chunk ${chunk.ID} - no valid embedding`);
    continue;
}
```

---

## 性能优化

### 1. 批量处理

```javascript
// ❌ 慢：逐个处理
for (const rule of rules) {
    const embedding = await genAIService.generateEmbedding(rule.description);
    await UPDATE(PolicyRule).set({ embedding }).where({ ID: rule.ID });
}

// ✅ 快：批量处理
const BATCH_SIZE = 10;
for (let i = 0; i < rules.length; i += BATCH_SIZE) {
    const batch = rules.slice(i, i + BATCH_SIZE);

    // 并行生成 embeddings
    const embeddings = await Promise.all(
        batch.map(rule => genAIService.generateEmbedding(rule.description))
    );

    // 批量更新
    await Promise.all(
        batch.map((rule, idx) =>
            UPDATE(PolicyRule)
                .set({ embedding: embeddings[idx] })
                .where({ ID: rule.ID })
        )
    );
}
```

### 2. 使用索引

```sql
-- ✅ 创建 COSINE 索引（显著提升查询速度）
INDEX "RULE_VECTOR_IDX"
ON "EXPENSE_MANAGEMENT_POLICYRULE" ("embedding")
COSINE;
```

### 3. 限制返回数量

```javascript
// ✅ 使用 LIMIT 减少数据传输
const query = `
    SELECT
        ID,
        ruleID,
        COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) as similarity
    FROM expense_management_PolicyRule
    WHERE policy_ID = ?
      AND embedding IS NOT NULL
      AND COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) > ?
    ORDER BY similarity DESC
    LIMIT ?
`;

const results = await cds.run(query, [
    embeddingStr,
    policyID,
    embeddingStr,
    threshold,
    topK
]);
```

### 4. 缓存 Embeddings

```javascript
// ✅ 缓存不变的 embeddings
class EmbeddingCache {
    constructor() {
        this.cache = new Map();
    }

    async getOrGenerate(text) {
        const key = this.hashText(text);

        if (this.cache.has(key)) {
            return this.cache.get(key);
        }

        const embedding = await genAIService.generateEmbedding(text);
        this.cache.set(key, embedding);

        return embedding;
    }

    hashText(text) {
        return crypto.createHash('sha256').update(text).digest('hex');
    }
}
```

### 5. 异步处理

```javascript
// ✅ 后台处理大量 embeddings
this.on('generatePolicyRuleEmbeddings', async (req) => {
    const { policyID } = req.data;

    // 立即返回，避免超时
    setTimeout(async () => {
        await this.generateEmbeddingsInBackground(policyID);
    }, 0);

    return {
        message: 'Embedding generation started in background',
        policyID
    };
});
```

---

## 总结

### ✅ 关键要点

1. **HANA 字段名大写**：原生 SQL 查询返回大写字段名，需要兼容处理
2. **TO_REAL_VECTOR 格式**：必须传递 JSON 字符串 `'[0.1, 0.2, ...]'`
3. **Buffer 转换**：确保对齐和精确维度（1536）
4. **前端参数覆盖**：注意前端传参优先级高于后端默认值
5. **相似度阈值**：实际场景通常需要较低阈值（1-30%）

### 🚀 开发流程

1. **定义 Schema**：使用 `LargeBinary` 存储 vectors
2. **创建索引**：使用 `.hdbindex` 文件创建 COSINE 索引
3. **生成 Embeddings**：调用 OpenAI/Google API
4. **存储为 Buffer**：`Buffer.from(new Float32Array(embedding).buffer)`
5. **向量搜索**：使用 `COSINE_SIMILARITY()` 和 `TO_REAL_VECTOR()`
6. **规范化结果**：处理大写字段名
7. **应用阈值**：基于实际分布设置

### 📚 参考资源

- [SAP HANA Cloud Vector Engine Documentation](https://help.sap.com/docs/hana-cloud-database/sap-hana-cloud-sap-hana-database-vector-engine-guide)
- [SAP CAP Documentation](https://cap.cloud.sap/docs/)
- [OpenAI Embeddings Guide](https://platform.openai.com/docs/guides/embeddings)
- [Google Generative AI Embeddings](https://ai.google.dev/gemini-api/docs/embeddings)

---

**文档版本**: 1.0
**最后更新**: 2026-04-12
**作者**: Based on real project experience
**适用场景**: SAP CAP + HANA Cloud Vector Engine + AI Embeddings
