using {expense.management as db} from '../db/schema';

/**
 * Policy Service
 * Manages expense policies and their associated rules
 */
service PolicyService {
    /**
     * Expense Policy entity
     * Main table for managing expense policies with different versions and statuses
     */
    @odata.draft.enabled: false
    entity ExpensePolicy as projection on db.ExpensePolicy {
        *,
        virtual null as statusCriticality : Integer,
        virtual null as ruleCount         : Integer
    } actions {
        action activate() returns String;
        action retire()   returns String;
        action uploadDoc() returns String;
        action ruleMapping() returns String;
    };

    /**
     * Policy Rule entity
     * Contains specific rules and thresholds for each policy
     */
    @odata.draft.enabled: false
    entity PolicyRule    as projection on db.PolicyRule {
        ID,
        createdAt,
        createdBy,
        modifiedAt,
        modifiedBy,
        ruleID,
        ruleType,
        category,
        cityTier,
        thresholdValue,
        severity,
        weight,
        description,
        embeddingGenerated,
        embeddingTimestamp,
        policy
    };

    /**
     * Policy Document entity
     * Documents attached to policies
     */
    @odata.draft.enabled: false
    entity PolicyDocument as projection on db.PolicyDocument actions {
        action deleteDocument() returns String;
    };

    /**
     * Document Chunk entity
     * Text chunks extracted from documents
     */
    @odata.draft.enabled: false
    entity DocumentChunk as projection on db.DocumentChunk {
        ID,
        createdAt,
        createdBy,
        modifiedAt,
        modifiedBy,
        document,
        policy,
        chunkIndex,
        content,
        contentLength,
        pageNumber,
        startPosition,
        endPosition,
        embeddingGenerated,
        embeddingTimestamp,
        embeddingModel,
        ruleMappings
    };

    /**
     * Chunk Rule Mapping entity
     * Maps document chunks to policy rules
     */
    @odata.draft.enabled: false
    entity ChunkRuleMapping as projection on db.ChunkRuleMapping;

    // Actions for policy management

    /**
     * Activate a policy
     */
    action activatePolicy(policyID : String) returns String;

    /**
     * Retire a policy
     */
    action retirePolicy(policyID : String) returns String;

    /**
     * Validate expense against policy rules
     */
    function validateExpense(
        policyID : String,
        category : String,
        amount : Decimal,
        cityTier : String
    ) returns {
        isValid : Boolean;
        violations : array of {
            ruleID : String;
            message : String;
            severity : String;
        };
        riskScore : Integer;
    };

    /**
     * Upload and process policy document
     */
    action uploadPolicyDocument(
        policyID : String,
        fileName : String,
        content : LargeBinary,
        mimeType : String
    ) returns {
        documentID : String;
        fileName : String;
        status : String;
        message : String;
    };

    /**
     * Process document into chunks
     */
    action processDocument(
        documentID : String,
        chunkSize : Integer,
        overlapSize : Integer
    ) returns {
        documentID : String;
        chunkCount : Integer;
        status : String;
        message : String;
    };

    /**
     * Map chunk to rule manually
     */
    action mapChunkToRule(
        chunkID : String,
        ruleID : String,
        relevanceScore : Decimal,
        notes : String
    ) returns {
        mappingID : String;
        message : String;
    };

    /**
     * Auto-map chunks to rules based on keywords
     */
    action autoMapChunksToRules(
        documentID : String
    ) returns {
        mappingCount : Integer;
        message : String;
    };

    /**
     * 🆕 Generate embeddings for a rule
     */
    action generateRuleEmbedding(
        ruleID : UUID
    ) returns {
        ruleID : UUID;
        success : Boolean;
        message : String;
    };

    /**
     * 🆕 Generate embeddings for all rules in a policy
     */
    action generatePolicyRuleEmbeddings(
        policyID : UUID
    ) returns {
        policyID : UUID;
        processedCount : Integer;
        successCount : Integer;
        message : String;
    };

    /**
     * 🆕 Generate embeddings for document chunks
     */
    action generateChunkEmbeddings(
        documentID : UUID
    ) returns {
        documentID : UUID;
        processedCount : Integer;
        successCount : Integer;
        message : String;
    };

    /**
     * 🆕 Auto-map a single chunk to similar rules using vector search
     */
    action autoMapChunkVector(
        chunkID : UUID,
        topK : Integer,
        threshold : Decimal
    ) returns {
        chunkID : UUID;
        mappedCount : Integer;
        suggestions : array of {
            ruleID : String;
            similarity : Decimal;
            category : String;
        };
        message : String;
    };

    /**
     * 🆕 Auto-map all chunks in a policy using vector search
     */
    action autoMapAllChunksVector(
        policyID : UUID,
        topK : Integer,
        threshold : Decimal
    ) returns {
        policyID : UUID;
        processedChunks : Integer;
        totalMappings : Integer;
        avgSimilarity : Decimal;
        message : String;
    };

    /**
     * 🔍 Debug: Inspect embedding storage
     * Shows metadata about stored embeddings for rules and chunks
     */
    action inspectEmbeddings(
        policyID : UUID
    ) returns {
        policyID : UUID;
        rules : {
            count : Integer;
            withEmbeddings : Integer;
            details : array of {
                ruleID : String;
                category : String;
                hasEmbedding : Boolean;
                dimensions : Integer;
            };
        };
        chunks : {
            count : Integer;
            withEmbeddings : Integer;
            details : array of {
                chunkIndex : Integer;
                hasEmbedding : Boolean;
                dimensions : Integer;
                contentPreview : String;
            };
        };
        sampleEmbedding : {
            ruleID : String;
            dimensions : String;
            first10 : array of Decimal;
        };
    };
}
