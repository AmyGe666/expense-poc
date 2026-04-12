const cds = require('@sap/cds');
const { v4: uuidv4 } = require('uuid');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

// 🆕 Import GenAI and Vector Search services
const genAIService = require('./lib/genai-service');
const vectorSearch = require('./lib/vector-search');

module.exports = cds.service.impl(async function () {
    const { ExpensePolicy, PolicyRule, PolicyDocument, DocumentChunk, ChunkRuleMapping } = this.entities;

    // 🆕 Initialize GenAI service on startup
    await genAIService.initialize().catch(err => {
        console.warn('⚠️  GenAI service initialization failed:', err.message);
        console.warn('⚠️  Vector-based auto-mapping will not be available');
    });

    /**
     * Before creating a policy, validate the policy ID format
     */
    this.before('CREATE', 'ExpensePolicy', async (req) => {
        const policy = req.data;

        // Validate policy ID format (e.g., EXP_TRAVEL_2026)
        if (!policy.policyID || !/^[A-Z_0-9]+$/.test(policy.policyID)) {
            req.error(400, 'Invalid policy ID format. Use uppercase letters, numbers, and underscores only.');
        }

        // Validate effective dates
        if (policy.effectiveFrom && policy.effectiveTo) {
            if (new Date(policy.effectiveFrom) > new Date(policy.effectiveTo)) {
                req.error(400, 'Effective From date must be before Effective To date.');
            }
        }
    });

    /**
     * Before creating a rule, validate the rule ID format
     */
    this.before('CREATE', 'PolicyRule', async (req) => {
        const rule = req.data;

        // Validate rule ID format (e.g., MEAL_TIER1_MAX)
        if (!rule.ruleID || !/^[A-Z_0-9]+$/.test(rule.ruleID)) {
            req.error(400, 'Invalid rule ID format. Use uppercase letters, numbers, and underscores only.');
        }

        // Validate threshold value for Threshold type rules
        if (rule.ruleType === 'Threshold' && (!rule.thresholdValue || rule.thresholdValue <= 0)) {
            req.error(400, 'Threshold rules must have a positive threshold value.');
        }
    });

    /**
     * Action: Activate a policy
     */
    this.on('activatePolicy', async (req) => {
        const { policyID } = req.data;

        // Find the policy by policyID
        const policy = await SELECT.one.from(ExpensePolicy).where({ policyID });

        if (!policy) {
            return req.error(404, `Policy ${policyID} not found.`);
        }

        if (policy.status === 'Active') {
            return req.error(400, `Policy ${policyID} is already active.`);
        }

        // Update policy status to Active
        await UPDATE(ExpensePolicy).set({ status: 'Active' }).where({ ID: policy.ID });

        return `Policy ${policyID} has been activated successfully.`;
    });

    /**
     * Action: Retire a policy
     */
    this.on('retirePolicy', async (req) => {
        const { policyID } = req.data;

        // Find the policy by policyID
        const policy = await SELECT.one.from(ExpensePolicy).where({ policyID });

        if (!policy) {
            return req.error(404, `Policy ${policyID} not found.`);
        }

        if (policy.status === 'Retired') {
            return req.error(400, `Policy ${policyID} is already retired.`);
        }

        // Update policy status to Retired
        await UPDATE(ExpensePolicy).set({ status: 'Retired' }).where({ ID: policy.ID });

        return `Policy ${policyID} has been retired successfully.`;
    });

    /**
     * Function: Validate expense against policy rules
     */
    this.on('validateExpense', async (req) => {
        const { policyID, category, amount, cityTier } = req.data;

        // Find the active policy
        const policy = await SELECT.one.from(ExpensePolicy)
            .where({ policyID, status: 'Active' });

        if (!policy) {
            return req.error(404, `Active policy ${policyID} not found.`);
        }

        // Get applicable rules
        const rules = await SELECT.from(PolicyRule)
            .where({ 'policy_ID': policy.ID })
            .and({ category })
            .and({ cityTier: { in: [cityTier, null] } }); // Match specific tier or null (applies to all)

        const violations = [];
        let riskScore = 0;

        // Check each rule
        for (const rule of rules) {
            let violated = false;

            switch (rule.ruleType) {
                case 'Threshold':
                    if (amount > rule.thresholdValue) {
                        violated = true;
                        violations.push({
                            ruleID: rule.ruleID,
                            message: `Amount ${amount} exceeds threshold ${rule.thresholdValue} for ${category} in city tier ${cityTier}.`,
                            severity: rule.severity
                        });
                    }
                    break;
                case 'Mandatory':
                    // Mandatory rules would require additional context (e.g., receipt required)
                    // This is a placeholder for demonstration
                    break;
                case 'Boolean':
                    // Boolean rules would check yes/no conditions
                    // This is a placeholder for demonstration
                    break;
            }

            if (violated && rule.weight) {
                riskScore += rule.weight;
            }
        }

        return {
            isValid: violations.length === 0,
            violations,
            riskScore
        };
    });

    /**
     * Bound Action: Activate a policy
     */
    this.on('activate', 'ExpensePolicy', async (req) => {
        const policy = await SELECT.one.from(ExpensePolicy).where({ ID: req.params[0].ID });

        if (!policy) {
            return req.error(404, 'Policy not found.');
        }

        if (policy.status === 'Active') {
            return req.error(400, `Policy ${policy.policyID} is already active.`);
        }

        await UPDATE(ExpensePolicy).set({ status: 'Active' }).where({ ID: policy.ID });

        return `Policy ${policy.policyID} has been activated successfully.`;
    });

    /**
     * Bound Action: Retire a policy
     */
    this.on('retire', 'ExpensePolicy', async (req) => {
        const policy = await SELECT.one.from(ExpensePolicy).where({ ID: req.params[0].ID });

        if (!policy) {
            return req.error(404, 'Policy not found.');
        }

        if (policy.status === 'Retired') {
            return req.error(400, `Policy ${policy.policyID} is already retired.`);
        }

        await UPDATE(ExpensePolicy).set({ status: 'Retired' }).where({ ID: policy.ID });

        return `Policy ${policy.policyID} has been retired successfully.`;
    });

    /**
     * Bound Action: Upload Document (triggers UI dialog)
     */
    this.on('uploadDoc', 'ExpensePolicy', async (req) => {
        // This is just a placeholder - the actual upload is handled by the UI controller
        return 'Upload dialog will be shown by UI';
    });

    /**
     * Bound Action: Rule Mapping (triggers UI dialog)
     */
    this.on('ruleMapping', 'ExpensePolicy', async (req) => {
        // This is just a placeholder - the actual mapping is handled by the UI controller
        return 'Rule mapping dialog will be shown by UI';
    });

    /**
     * After reading policies, calculate virtual fields
     */
    this.after('READ', 'ExpensePolicy', async (policies, req) => {
        if (!policies) return;

        const policiesArray = Array.isArray(policies) ? policies : [policies];

        for (const policy of policiesArray) {
            // Set status criticality
            if (policy.status === 'Active') {
                policy.statusCriticality = 3; // Green/Success
            } else if (policy.status === 'Draft') {
                policy.statusCriticality = 2; // Yellow/Warning
            } else if (policy.status === 'Retired') {
                policy.statusCriticality = 0; // Grey/Neutral
            }

            // Count associated rules
            if (policy.ID) {
                const ruleCount = await SELECT.from(PolicyRule)
                    .where({ 'policy_ID': policy.ID })
                    .columns('count(*) as count');

                policy.ruleCount = ruleCount[0]?.count || 0;
            }
        }
    });

    /**
     * After reading rules, calculate virtual fields
     */
    this.after('READ', 'PolicyRule', async (rules, req) => {
        if (!rules) return;

        const rulesArray = Array.isArray(rules) ? rules : [rules];

        for (const rule of rulesArray) {
            // Set severity criticality
            if (rule.severity === 'Hard') {
                rule.severityCriticality = 1; // Red/Error
            } else if (rule.severity === 'Soft') {
                rule.severityCriticality = 2; // Yellow/Warning
            }
        }
    });

    // ============ Document Processing Functions ============

    /**
     * Helper: Extract text from PDF buffer
     */
    async function extractTextFromPDF(buffer) {
        try {
            const data = await pdfParse(buffer);
            return {
                text: data.text,
                pageCount: data.numpages,
                info: data.info
            };
        } catch (error) {
            throw new Error(`PDF parsing failed: ${error.message}`);
        }
    }

    /**
     * Helper: Extract text from DOCX buffer
     */
    async function extractTextFromDOCX(buffer) {
        try {
            const result = await mammoth.extractRawText({ buffer });
            return {
                text: result.value,
                pageCount: 1, // DOCX doesn't have clear page boundaries
                info: {}
            };
        } catch (error) {
            throw new Error(`DOCX parsing failed: ${error.message}`);
        }
    }

    /**
     * Helper: Split text into chunks with overlap
     */
    function splitIntoChunks(text, chunkSize = 500, overlapSize = 50) {
        const chunks = [];
        let startPos = 0;
        let chunkIndex = 0;

        while (startPos < text.length) {
            const endPos = Math.min(startPos + chunkSize, text.length);
            const chunkText = text.substring(startPos, endPos);

            chunks.push({
                chunkIndex: chunkIndex++,
                content: chunkText.trim(),
                contentLength: chunkText.trim().length,
                startPosition: startPos,
                endPosition: endPos
            });

            // Move forward by chunkSize - overlapSize
            startPos += (chunkSize - overlapSize);
        }

        return chunks;
    }

    /**
     * Helper: Find relevant rules for a chunk based on keywords
     */
    async function findRelevantRules(chunkContent, policyID) {
        // Get all rules for the policy
        const policy = await SELECT.one.from(ExpensePolicy).where({ policyID });
        if (!policy) return [];

        const rules = await SELECT.from(PolicyRule).where({ 'policy_ID': policy.ID });

        const mappings = [];

        // Simple keyword matching for now
        const keywords = {
            'hotel': ['accommodation', 'lodging'],
            'flight': ['transportation', 'airfare'],
            'meal': ['food', 'dining', 'restaurant'],
            'tier1': ['beijing', 'shanghai', 'shenzhen'],
            'tier2': ['provincial', 'capital'],
            'tier3': ['city', 'cities']
        };

        for (const rule of rules) {
            let score = 0;
            const lowerContent = chunkContent.toLowerCase();
            const lowerCategory = rule.category ? rule.category.toLowerCase() : '';
            const lowerRuleID = rule.ruleID ? rule.ruleID.toLowerCase() : '';

            // Check if chunk mentions the rule category
            if (lowerCategory && lowerContent.includes(lowerCategory)) {
                score += 0.5;
            }

            // Check for keyword matches
            for (const [key, synonyms] of Object.entries(keywords)) {
                if (lowerRuleID.includes(key) || lowerCategory.includes(key)) {
                    for (const synonym of synonyms) {
                        if (lowerContent.includes(synonym)) {
                            score += 0.2;
                        }
                    }
                }
            }

            // Check for threshold mentions
            if (rule.thresholdValue && lowerContent.includes(rule.thresholdValue.toString())) {
                score += 0.3;
            }

            if (score > 0.3) { // Only include if relevance score is above threshold
                mappings.push({
                    ruleID: rule.ID,
                    relevanceScore: Math.min(score, 1.0).toFixed(4)
                });
            }
        }

        return mappings;
    }

    /**
     * Action: Upload policy document
     */
    this.on('uploadPolicyDocument', async (req) => {
        const { policyID, fileName, content, mimeType } = req.data;

        // Validate policy exists - try to find by policyID (string) or ID (UUID)
        let policy = await SELECT.one.from(ExpensePolicy).where({ policyID });

        // If not found by policyID string, try by ID (UUID)
        if (!policy) {
            policy = await SELECT.one.from(ExpensePolicy).where({ ID: policyID });
        }

        if (!policy) {
            return req.error(404, `Policy ${policyID} not found.`);
        }

        // Convert base64 string to Buffer
        let contentBuffer;
        if (typeof content === 'string') {
            // Assume it's base64 encoded
            contentBuffer = Buffer.from(content, 'base64');
        } else {
            contentBuffer = content;
        }

        // Create document record
        const documentID = uuidv4();
        await INSERT.into(PolicyDocument).entries({
            ID: documentID,
            policy_ID: policy.ID,
            fileName,
            fileSize: contentBuffer ? contentBuffer.length : 0,
            mimeType,
            content: contentBuffer,
            status: 'Uploaded',
            chunkCount: 0
        });

        return {
            documentID,
            fileName,
            status: 'Uploaded',
            message: `Document ${fileName} uploaded successfully. Use processDocument to extract chunks.`
        };
    });

    /**
     * Action: Process document into chunks
     */
    this.on('processDocument', async (req) => {
        const { documentID, chunkSize = 500, overlapSize = 50 } = req.data;

        // Get document - explicitly select all columns including content
        const document = await SELECT.one.from(PolicyDocument).columns([
            'ID', 'policy_ID', 'fileName', 'fileSize', 'mimeType', 'content', 'status', 'chunkCount'
        ]).where({ ID: documentID });

        if (!document) {
            return req.error(404, `Document ${documentID} not found.`);
        }

        console.log('Processing document:', {
            documentID,
            fileName: document.fileName,
            mimeType: document.mimeType,
            contentType: typeof document.content,
            contentIsBuffer: Buffer.isBuffer(document.content),
            contentLength: document.content ? document.content.length : 0,
            hasContent: !!document.content
        });

        // Validate content exists
        if (!document.content) {
            return req.error(400, 'Document has no content. Please re-upload the document.');
        }

        // Update status to Processing
        await UPDATE(PolicyDocument).set({ status: 'Processing' }).where({ ID: documentID });

        try {
            let extractedData;

            // Handle stream content from HANA
            let contentBuffer;
            if (document.content && typeof document.content.pipe === 'function') {
                // Content is a Readable stream, convert to buffer
                console.log('Content is a stream, converting to buffer...');
                const chunks = [];
                for await (const chunk of document.content) {
                    chunks.push(chunk);
                }
                contentBuffer = Buffer.concat(chunks);
                console.log('Stream converted to buffer:', {
                    isBuffer: Buffer.isBuffer(contentBuffer),
                    length: contentBuffer.length
                });
            } else if (Buffer.isBuffer(document.content)) {
                // Content is already a Buffer
                contentBuffer = document.content;
            } else if (typeof document.content === 'string') {
                // Content is a base64 string
                contentBuffer = Buffer.from(document.content, 'base64');
            } else {
                throw new Error('Unsupported content type');
            }

            console.log('Content buffer created:', {
                isBuffer: Buffer.isBuffer(contentBuffer),
                length: contentBuffer.length
            });

            // Detect mime type from file extension if mimeType is empty or generic
            let mimeType = document.mimeType || '';
            if (!mimeType || mimeType === 'application/octet-stream') {
                const ext = document.fileName.split('.').pop().toLowerCase();
                if (ext === 'pdf') {
                    mimeType = 'application/pdf';
                } else if (ext === 'docx') {
                    mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                } else if (ext === 'txt') {
                    mimeType = 'text/plain';
                }
            }

            console.log('Detected MIME type:', mimeType);

            // Extract text based on mime type
            if (mimeType === 'application/pdf') {
                extractedData = await extractTextFromPDF(contentBuffer);
            } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
                extractedData = await extractTextFromDOCX(contentBuffer);
            } else if (mimeType === 'text/plain' || mimeType.startsWith('text/')) {
                extractedData = {
                    text: contentBuffer.toString('utf8'),
                    pageCount: 1,
                    info: {}
                };
            } else {
                throw new Error(`Unsupported file type: ${mimeType}. Supported types: PDF, DOCX, TXT`);
            }

            console.log('Text extracted:', {
                textLength: extractedData.text.length,
                pageCount: extractedData.pageCount
            });

            // Validate extracted text
            if (!extractedData.text || extractedData.text.trim().length === 0) {
                throw new Error('No text content could be extracted from the document');
            }

            // Split into chunks
            const chunks = splitIntoChunks(extractedData.text, chunkSize, overlapSize);

            console.log(`Created ${chunks.length} chunks`);

            // Save chunks to database
            for (const chunk of chunks) {
                const chunkID = uuidv4();
                await INSERT.into(DocumentChunk).entries({
                    ID: chunkID,
                    document_ID: documentID,
                    policy_ID: document.policy_ID,  // 🆕 Add policy reference
                    chunkIndex: chunk.chunkIndex,
                    content: chunk.content,
                    contentLength: chunk.contentLength,
                    startPosition: chunk.startPosition,
                    endPosition: chunk.endPosition,
                    pageNumber: 1 // TODO: Calculate actual page number for PDFs
                });
            }

            console.log(`✅ Saved ${chunks.length} chunks to database`);

            // 🆕 Automatically generate embeddings for chunks
            console.log('🚀 Generating embeddings for chunks...');
            try {
                const createdChunks = await SELECT.from(DocumentChunk).where({ document_ID: documentID });
                let embeddingSuccess = 0;

                for (const chunk of createdChunks) {
                    try {
                        const embedding = await genAIService.generateEmbedding(chunk.content);
                        const embeddingVector = genAIService.embeddingToHanaVector(embedding);

                        // Use native SQL for REAL_VECTOR type compatibility
                        await cds.run(
                            `UPDATE expense_management_DocumentChunk
                             SET embedding = TO_REAL_VECTOR(?),
                                 embeddingGenerated = ?,
                                 embeddingTimestamp = ?,
                                 embeddingModel = ?
                             WHERE ID = ?`,
                            [embeddingVector, true, new Date().toISOString(), 'text-embedding-ada-002', chunk.ID]
                        );

                        embeddingSuccess++;
                        console.log(`  ✅ Generated embedding for chunk ${chunk.chunkIndex}`);
                    } catch (embError) {
                        console.error(`  ❌ Failed to generate embedding for chunk ${chunk.chunkIndex}:`, embError.message);
                    }
                }

                console.log(`✅ Generated ${embeddingSuccess}/${createdChunks.length} embeddings`);
            } catch (embError) {
                console.warn('⚠️  Failed to auto-generate embeddings:', embError.message);
                console.warn('⚠️  You can generate embeddings manually using generateChunkEmbeddings action');
            }

            // Update document status
            await UPDATE(PolicyDocument)
                .set({
                    status: 'Processed',
                    chunkCount: chunks.length
                })
                .where({ ID: documentID });

            return {
                documentID,
                chunkCount: chunks.length,
                status: 'Processed',
                message: `Document processed successfully. ${chunks.length} chunks created.`
            };

        } catch (error) {
            console.error('Document processing error:', error);
            // Update status to Failed
            await UPDATE(PolicyDocument).set({ status: 'Failed' }).where({ ID: documentID });

            return req.error(500, `Document processing failed: ${error.message}`);
        }
    });

    /**
     * Action: Map chunk to rule manually
     */
    this.on('mapChunkToRule', async (req) => {
        const { chunkID, ruleID, relevanceScore = 1.0, notes = '' } = req.data;

        // Validate chunk exists
        const chunk = await SELECT.one.from(DocumentChunk).where({ ID: chunkID });
        if (!chunk) {
            return req.error(404, `Chunk ${chunkID} not found.`);
        }

        // Validate rule exists
        const rule = await SELECT.one.from(PolicyRule).where({ ID: ruleID });
        if (!rule) {
            return req.error(404, `Rule ${ruleID} not found.`);
        }

        // Create mapping
        const mappingID = uuidv4();
        await INSERT.into(ChunkRuleMapping).entries({
            ID: mappingID,
            chunk_ID: chunkID,
            rule_ID: ruleID,
            relevanceScore,
            mappingType: 'Manual',
            confidence: 1.0,
            notes
        });

        return {
            mappingID,
            message: `Chunk mapped to rule ${rule.ruleID} successfully.`
        };
    });

    /**
     * Action: Auto-map chunks to rules
     */
    this.on('autoMapChunksToRules', async (req) => {
        const { documentID } = req.data;

        // Get document and policy
        const document = await SELECT.one.from(PolicyDocument).where({ ID: documentID });
        if (!document) {
            return req.error(404, `Document ${documentID} not found.`);
        }

        const policy = await SELECT.one.from(ExpensePolicy).where({ ID: document.policy_ID });
        if (!policy) {
            return req.error(404, 'Policy not found for document.');
        }

        // Get all chunks for this document
        const chunks = await SELECT.from(DocumentChunk).where({ document_ID: documentID });

        let mappingCount = 0;

        // Process each chunk
        for (const chunk of chunks) {
            const relevantRules = await findRelevantRules(chunk.content, policy.policyID);

            for (const mapping of relevantRules) {
                const mappingID = uuidv4();
                await INSERT.into(ChunkRuleMapping).entries({
                    ID: mappingID,
                    chunk_ID: chunk.ID,
                    rule_ID: mapping.ruleID,
                    relevanceScore: mapping.relevanceScore,
                    mappingType: 'Keyword',
                    confidence: mapping.relevanceScore,
                    notes: 'Auto-mapped based on keyword matching'
                });
                mappingCount++;
            }
        }

        return {
            mappingCount,
            message: `Auto-mapped ${mappingCount} chunk-rule relationships.`
        };
    });

    // ========================================
    // 🆕 VECTOR-BASED AUTO-MAPPING ACTIONS
    // ========================================

    /**
     * Action: Generate embedding for a single rule
     */
    this.on('generateRuleEmbedding', async (req) => {
        const { ruleID } = req.data;

        try {
            // Get rule
            const rule = await SELECT.one.from(PolicyRule).where({ ID: ruleID });
            if (!rule) {
                return req.error(404, `Rule ${ruleID} not found`);
            }

            // Generate text for embedding (combine category + description)
            const textForEmbedding = `${rule.category || ''}: ${rule.description || ''}`.trim();

            if (!textForEmbedding) {
                return req.error(400, 'Rule has no description to generate embedding');
            }

            console.log(`Generating embedding for rule: ${rule.ruleID}`);

            // Generate embedding
            const embedding = await genAIService.generateEmbedding(textForEmbedding);
            const embeddingVector = genAIService.embeddingToHanaVector(embedding);

            // Update rule with embedding using native SQL
            await cds.run(
                `UPDATE expense_management_PolicyRule
                 SET embedding = TO_REAL_VECTOR(?),
                     embeddingGenerated = ?,
                     embeddingTimestamp = ?
                 WHERE ID = ?`,
                [embeddingVector, true, new Date().toISOString(), ruleID]
            );

            console.log(`✅ Embedding generated for rule: ${rule.ruleID}`);

            return {
                ruleID: ruleID,
                success: true,
                message: `Embedding generated for rule ${rule.ruleID}`
            };

        } catch (error) {
            console.error('Error generating rule embedding:', error);
            return req.error(500, `Failed to generate embedding: ${error.message}`);
        }
    });

    /**
     * Action: Generate embeddings for all rules in a policy
     */
    this.on('generatePolicyRuleEmbeddings', async (req) => {
        const { policyID } = req.data;

        try {
            // Get all rules for this policy
            const rules = await SELECT.from(PolicyRule).where({ policy_ID: policyID });

            if (!rules || rules.length === 0) {
                return req.error(404, 'No rules found for this policy');
            }

            console.log(`Generating embeddings for ${rules.length} rules...`);

            let successCount = 0;
            let processedCount = 0;

            for (const rule of rules) {
                processedCount++;

                try {
                    const textForEmbedding = `${rule.category || ''}: ${rule.description || ''}`.trim();

                    if (!textForEmbedding) {
                        console.log(`Skipping rule ${rule.ruleID} - no description`);
                        continue;
                    }

                    // Generate embedding
                    const embedding = await genAIService.generateEmbedding(textForEmbedding);
                    const embeddingVector = genAIService.embeddingToHanaVector(embedding);

                    // Update rule using native SQL
                    await cds.run(
                        `UPDATE expense_management_PolicyRule
                         SET embedding = TO_REAL_VECTOR(?),
                             embeddingGenerated = ?,
                             embeddingTimestamp = ?
                         WHERE ID = ?`,
                        [embeddingVector, true, new Date().toISOString(), rule.ID]
                    );

                    successCount++;
                    console.log(`✅ ${processedCount}/${rules.length}: ${rule.ruleID}`);

                } catch (error) {
                    console.error(`Failed to process rule ${rule.ruleID}:`, error.message);
                }
            }

            return {
                policyID: policyID,
                processedCount: processedCount,
                successCount: successCount,
                message: `Generated embeddings for ${successCount}/${processedCount} rules`
            };

        } catch (error) {
            console.error('Error generating policy rule embeddings:', error);
            return req.error(500, `Failed: ${error.message}`);
        }
    });

    /**
     * Action: Generate embeddings for document chunks
     */
    this.on('generateChunkEmbeddings', async (req) => {
        const { documentID } = req.data;

        try {
            // Get all chunks for this document
            const chunks = await SELECT.from(DocumentChunk).where({ document_ID: documentID });

            if (!chunks || chunks.length === 0) {
                return req.error(404, 'No chunks found for this document');
            }

            console.log(`Generating embeddings for ${chunks.length} chunks...`);

            let successCount = 0;
            let processedCount = 0;

            for (const chunk of chunks) {
                processedCount++;

                try {
                    if (!chunk.content || chunk.content.trim().length === 0) {
                        console.log(`Skipping chunk ${chunk.chunkIndex} - empty content`);
                        continue;
                    }

                    // Generate embedding
                    const embedding = await genAIService.generateEmbedding(chunk.content);
                    const embeddingVector = genAIService.embeddingToHanaVector(embedding);

                    // Update chunk using native SQL
                    await cds.run(
                        `UPDATE expense_management_DocumentChunk
                         SET embedding = TO_REAL_VECTOR(?),
                             embeddingGenerated = ?,
                             embeddingTimestamp = ?,
                             embeddingModel = ?
                         WHERE ID = ?`,
                        [embeddingVector, true, new Date().toISOString(), 'text-embedding-ada-002', chunk.ID]
                    );

                    successCount++;
                    console.log(`✅ ${processedCount}/${chunks.length}: Chunk ${chunk.chunkIndex}`);

                } catch (error) {
                    console.error(`Failed to process chunk ${chunk.chunkIndex}:`, error.message);
                }
            }

            return {
                documentID: documentID,
                processedCount: processedCount,
                successCount: successCount,
                message: `Generated embeddings for ${successCount}/${processedCount} chunks`
            };

        } catch (error) {
            console.error('Error generating chunk embeddings:', error);
            return req.error(500, `Failed: ${error.message}`);
        }
    });

    /**
     * Action: Auto-map a single chunk to similar rules using vector search
     */
    this.on('autoMapChunkVector', async (req) => {
        const { chunkID, topK = 3, threshold = 0.7 } = req.data;

        try {
            // Get chunk with its policy
            const chunk = await SELECT.one.from(DocumentChunk).where({ ID: chunkID });
            if (!chunk) {
                return req.error(404, 'Chunk not found');
            }

            if (!chunk.embedding) {
                return req.error(400, 'Chunk has no embedding. Generate embeddings first.');
            }

            if (!chunk.policy_ID) {
                return req.error(400, 'Chunk has no policy reference');
            }

            console.log(`Searching for similar rules for chunk ${chunk.chunkIndex}...`);

            // Find similar rules using vector search
            const similarRules = await vectorSearch.findSimilarRules(
                chunk.embedding,
                chunk.policy_ID,
                topK,
                threshold
            );

            console.log(`Found ${similarRules.length} similar rules`);

            // Delete existing auto-mappings for this chunk
            await DELETE.from(ChunkRuleMapping).where({
                chunk_ID: chunkID,
                mappingType: 'Semantic'
            });

            // Create new mappings
            let mappedCount = 0;
            for (const rule of similarRules) {
                const mappingID = uuidv4();
                await INSERT.into(ChunkRuleMapping).entries({
                    ID: mappingID,
                    chunk_ID: chunkID,
                    rule_ID: rule.ID,
                    relevanceScore: rule.similarity,
                    mappingType: 'Semantic',
                    confidence: rule.similarity,
                    notes: `Auto-mapped via vector search (${(rule.similarity * 100).toFixed(1)}% similarity)`
                });
                mappedCount++;
            }

            // Prepare suggestions
            const suggestions = similarRules.map(r => ({
                ruleID: r.ruleID,
                similarity: r.similarity,
                category: r.category
            }));

            return {
                chunkID: chunkID,
                mappedCount: mappedCount,
                suggestions: suggestions,
                message: `Mapped chunk to ${mappedCount} similar rules`
            };

        } catch (error) {
            console.error('Error in autoMapChunkVector:', error);
            return req.error(500, `Auto-mapping failed: ${error.message}`);
        }
    });

    /**
     * Action: Auto-map all chunks in a policy using vector search
     */
    this.on('autoMapAllChunksVector', async (req) => {
        const { policyID, topK = 3, threshold = 0.01 } = req.data;  // Lower threshold to 1% for testing

        try {
            console.log(`Starting vector-based auto-mapping for policy ${policyID}...`);

            // Get all chunks for this policy with embeddings
            // Use native SQL to query the base table directly (not the service view)
            // ⚠️ IMPORTANT: HANA returns column names in UPPERCASE!
            console.log(`Querying chunks for policy ${policyID}...`);
            const chunks = await cds.run(
                `SELECT ID, chunkIndex, content, document_ID, policy_ID,
                        embeddingGenerated, embedding
                 FROM expense_management_DocumentChunk
                 WHERE policy_ID = ? AND embeddingGenerated = ?`,
                [policyID, true]
            );

            // ✅ Extract EMBEDDING (uppercase) and convert to proper format
            // HANA returns uppercase column names, so we need to access chunks[i].EMBEDDING
            const chunksWithEmbeddings = chunks.map(chunk => {
                let embedding = chunk.EMBEDDING;

                // Convert Buffer to array of numbers
                if (Buffer.isBuffer(embedding)) {
                    // Create a copy of the buffer to ensure proper alignment
                    // HANA stores REAL_VECTOR as binary format (4 bytes per float)
                    const alignedBuffer = Buffer.from(embedding);

                    // Expected: 1536 floats = 6144 bytes
                    const expectedBytes = 1536 * 4;
                    const actualBytes = alignedBuffer.length;

                    // Use the correct byte count (min of actual and expected)
                    const bytesToUse = Math.min(actualBytes, expectedBytes);
                    const floatCount = Math.floor(bytesToUse / 4);

                    const floatArray = new Float32Array(
                        alignedBuffer.buffer,
                        alignedBuffer.byteOffset,
                        floatCount
                    );
                    embedding = Array.from(floatArray);

                    // Ensure exactly 1536 dimensions
                    if (embedding.length > 1536) {
                        embedding = embedding.slice(0, 1536);
                    } else if (embedding.length < 1536) {
                        console.warn(`Warning: embedding has ${embedding.length} dimensions, expected 1536`);
                    }
                } else if (Array.isArray(embedding)) {
                    // Already an array, ensure 1536 dimensions
                    if (embedding.length > 1536) {
                        embedding = embedding.slice(0, 1536);
                    }
                } else if (typeof embedding === 'object' && embedding.constructor.name === 'Float32Array') {
                    // Float32Array, convert to regular array
                    embedding = Array.from(embedding);
                    if (embedding.length > 1536) {
                        embedding = embedding.slice(0, 1536);
                    }
                } else {
                    console.warn('Unknown embedding format:', typeof embedding, embedding?.constructor?.name);
                }

                return {
                    ...chunk,
                    embedding: embedding
                };
            });

            console.log(`Query returned ${chunksWithEmbeddings.length} chunks with embeddings extracted`);
            if (chunksWithEmbeddings.length > 0) {
                const firstEmb = chunksWithEmbeddings[0].embedding;
                console.log('First chunk embedding sample:', {
                    ID: chunksWithEmbeddings[0].ID,
                    hasEmbedding: !!firstEmb,
                    embeddingType: typeof firstEmb,
                    embeddingIsArray: Array.isArray(firstEmb),
                    embeddingLength: Array.isArray(firstEmb) ? firstEmb.length : 'N/A',
                    firstValues: Array.isArray(firstEmb) ? firstEmb.slice(0, 5) : 'N/A'
                });
            }

            if (!chunksWithEmbeddings || chunksWithEmbeddings.length === 0) {
                return req.error(404, 'No chunks with embeddings found. Generate embeddings first.');
            }

            console.log(`Processing ${chunksWithEmbeddings.length} chunks...`);

            // Delete existing semantic mappings for these chunks
            const chunkIDs = chunksWithEmbeddings.map(c => c.ID);
            await DELETE.from(ChunkRuleMapping).where({
                chunk_ID: { in: chunkIDs },
                mappingType: 'Semantic'
            });

            // Batch search for similar rules
            const searchResults = await vectorSearch.batchFindSimilarRules(
                chunksWithEmbeddings,  // 👈 使用提取了 embedding 的 chunks
                policyID,
                topK,
                threshold
            );

            // Create mappings
            let totalMappings = 0;
            let totalSimilarity = 0;
            let mappingCount = 0;

            for (const chunkID in searchResults) {
                const similarRules = searchResults[chunkID];

                for (const rule of similarRules) {
                    const mappingID = uuidv4();
                    await INSERT.into(ChunkRuleMapping).entries({
                        ID: mappingID,
                        chunk_ID: chunkID,
                        rule_ID: rule.ID,
                        relevanceScore: rule.similarity,
                        mappingType: 'Semantic',
                        confidence: rule.similarity,
                        notes: `Auto-mapped via vector search (${(rule.similarity * 100).toFixed(1)}% similarity)`
                    });

                    totalMappings++;
                    totalSimilarity += rule.similarity;
                    mappingCount++;
                }
            }

            // Calculate statistics
            const stats = vectorSearch.getSearchStatistics(searchResults);
            const avgSimilarity = mappingCount > 0 ? totalSimilarity / mappingCount : 0;

            console.log(`✅ Auto-mapping complete:`, {
                chunks: chunks.length,
                mappings: totalMappings,
                avgSimilarity: avgSimilarity.toFixed(3)
            });

            return {
                policyID: policyID,
                processedChunks: chunks.length,
                totalMappings: totalMappings,
                avgSimilarity: avgSimilarity,
                message: `Mapped ${totalMappings} chunk-rule pairs across ${chunks.length} chunks (avg similarity: ${(avgSimilarity * 100).toFixed(1)}%)`
            };

        } catch (error) {
            console.error('Error in autoMapAllChunksVector:', error);
            return req.error(500, `Auto-mapping failed: ${error.message}`);
        }
    });

    /**
     * Action: Delete document with cascade delete of chunks and mappings
     */
    this.on('deleteDocument', 'PolicyDocument', async (req) => {
        const documentID = req.params[0];

        console.log('deleteDocument called with params:', req.params);
        console.log('documentID:', documentID);

        try {
            console.log(`Starting cascade delete for document ${documentID}...`);

            // Get document info
            const document = await SELECT.one.from(PolicyDocument).where({ ID: documentID });
            if (!document) {
                return req.error(404, 'Document not found');
            }

            console.log(`Document: ${document.fileName} (${document.ID})`);

            // Get all chunks for this document
            const chunks = await SELECT.from(DocumentChunk).where({ document_ID: documentID });
            console.log(`Found ${chunks.length} chunks to delete`);

            if (chunks.length > 0) {
                const chunkIDs = chunks.map(c => c.ID);

                // Delete all chunk-rule mappings
                await DELETE.from(ChunkRuleMapping).where({ chunk_ID: { in: chunkIDs } });
                console.log(`✅ Deleted chunk-rule mappings`);

                // Delete all chunks
                await DELETE.from(DocumentChunk).where({ document_ID: documentID });
                console.log(`✅ Deleted ${chunks.length} chunks`);
            }

            // Delete the document
            await DELETE.from(PolicyDocument).where({ ID: documentID });
            console.log(`✅ Deleted document ${document.fileName}`);

            return `Successfully deleted document "${document.fileName}" and all associated data (${chunks.length} chunks, mappings, and embeddings)`;

        } catch (error) {
            console.error('Error deleting document:', error);
            return req.error(500, `Failed to delete document: ${error.message}`);
        }
    });

    /**
     * Debug action: Inspect embedding storage
     * Shows embedding metadata for rules and chunks
     */
    this.on('inspectEmbeddings', async (req) => {
        const { policyID } = req.data;

        if (!policyID) {
            return req.error(400, 'policyID is required');
        }

        try {
            // Query rule embeddings
            const rulesQuery = `
                SELECT
                    "ID",
                    "ruleID",
                    "category",
                    LEFT("description", 50) as description_preview,
                    CASE WHEN "embedding" IS NULL THEN 'NULL' ELSE 'EXISTS' END as embedding_status,
                    LENGTH("embedding") as embedding_bytes,
                    LENGTH("embedding") / 4 as embedding_dimensions
                FROM "EXPENSE_MANAGEMENT_POLICYRULE"
                WHERE "policy_ID" = ?
                ORDER BY "ruleID"
            `;

            const rules = await cds.run(rulesQuery, [policyID]);

            // Query chunk embeddings
            const chunksQuery = `
                SELECT
                    "ID",
                    "chunkIndex",
                    "document_ID",
                    LEFT("content", 50) as content_preview,
                    CASE WHEN "embedding" IS NULL THEN 'NULL' ELSE 'EXISTS' END as embedding_status,
                    LENGTH("embedding") / 4 as embedding_dimensions
                FROM "EXPENSE_MANAGEMENT_DOCUMENTCHUNK"
                WHERE "policy_ID" = ?
                ORDER BY "chunkIndex"
            `;

            const chunks = await cds.run(chunksQuery, [policyID]);

            // Get sample embedding values (first rule)
            let sampleEmbedding = null;
            if (rules.length > 0 && rules[0].EMBEDDING_STATUS === 'EXISTS') {
                const sampleQuery = `
                    SELECT "ruleID", "embedding"
                    FROM "EXPENSE_MANAGEMENT_POLICYRULE"
                    WHERE "policy_ID" = ?
                    LIMIT 1
                `;
                const sample = await cds.run(sampleQuery, [policyID]);

                if (sample.length > 0 && sample[0].embedding) {
                    let embedding = sample[0].embedding;

                    // Convert Buffer to array if needed
                    if (Buffer.isBuffer(embedding)) {
                        const floatArray = new Float32Array(
                            embedding.buffer,
                            embedding.byteOffset,
                            Math.min(embedding.length / 4, 10) // First 10 dimensions
                        );
                        embedding = Array.from(floatArray);
                    }

                    sampleEmbedding = {
                        ruleID: sample[0].RULEID || sample[0].ruleID,
                        dimensions: Array.isArray(embedding) ? embedding.length : 'unknown',
                        first10: Array.isArray(embedding) ? embedding.slice(0, 10) : embedding
                    };
                }
            }

            return {
                policyID,
                rules: {
                    count: rules.length,
                    withEmbeddings: rules.filter(r => r.EMBEDDING_STATUS === 'EXISTS').length,
                    details: rules.map(r => ({
                        ruleID: r.RULEID || r.ruleID,
                        category: r.CATEGORY || r.category,
                        hasEmbedding: r.EMBEDDING_STATUS === 'EXISTS',
                        dimensions: r.EMBEDDING_DIMENSIONS || 0
                    }))
                },
                chunks: {
                    count: chunks.length,
                    withEmbeddings: chunks.filter(c => c.EMBEDDING_STATUS === 'EXISTS').length,
                    details: chunks.map(c => ({
                        chunkIndex: c.CHUNKINDEX || c.chunkIndex,
                        hasEmbedding: c.EMBEDDING_STATUS === 'EXISTS',
                        dimensions: c.EMBEDDING_DIMENSIONS || 0,
                        contentPreview: (c.CONTENT_PREVIEW || c.content_preview || '').substring(0, 50)
                    }))
                },
                sampleEmbedding
            };

        } catch (error) {
            console.error('Error inspecting embeddings:', error);
            return req.error(500, `Failed to inspect embeddings: ${error.message}`);
        }
    });
});
