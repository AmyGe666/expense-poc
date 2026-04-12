namespace expense.management;

using {
    cuid,
    managed
} from '@sap/cds/common';

/**
 * Expense Policy - Main policy table
 */
entity ExpensePolicy : cuid, managed {
    policyID      : String(50) @title: 'Policy ID'; // e.g., EXP_TRAVEL_2026
    version       : String(20) @title: 'Version';
    status        : String(20) @title: 'Status' enum {
        Draft   = 'Draft';
        Active  = 'Active';
        Retired = 'Retired';
    } default 'Draft';
    effectiveFrom : Date @title: 'Effective From';
    effectiveTo   : Date @title: 'Effective To';
    owner         : String(100) @title: 'Owner Department';
    description   : String(500) @title: 'Description';

    // Association to policy rules
    rules         : Composition of many PolicyRule
                        on rules.policy = $self;

    // Association to policy documents
    documents     : Composition of many PolicyDocument
                        on documents.policy = $self;
}

/**
 * Policy Rule - Policy rules table
 */
entity PolicyRule : cuid, managed {
    ruleID         : String(50) @title: 'Rule ID'; // e.g., MEAL_TIER1_MAX
    ruleType       : String(20) @title: 'Rule Type' enum {
        Threshold = 'Threshold';
        Mandatory = 'Mandatory';
        Boolean   = 'Boolean';
    };
    category       : String(50) @title: 'Category'; // Expense category
    cityTier       : String(20) @title: 'City Tier'; // City tier level
    thresholdValue : Decimal(15, 2) @title: 'Threshold Value'; // Amount threshold
    severity       : String(10) @title: 'Severity' enum {
        Hard = 'Hard';
        Soft = 'Soft';
    } default 'Soft';
    weight         : Integer @title: 'Weight'; // Risk scoring weight
    description    : String(500) @title: 'Description';

    // Vector embedding for semantic search
    embedding      : Vector(1536) @title: 'Vector Embedding';
    embeddingGenerated : Boolean @title: 'Embedding Generated';
    embeddingTimestamp : DateTime @title: 'Embedding Generated At';

    // Association to policy
    policy         : Association to ExpensePolicy;
}

/**
 * Policy Document - Documents attached to policies
 */
entity PolicyDocument : cuid, managed {
    policy         : Association to ExpensePolicy;
    fileName       : String(255) @title: 'File Name';
    fileSize       : Integer @title: 'File Size (bytes)';
    mimeType       : String(100) @title: 'MIME Type';
    content        : LargeBinary @Core.MediaType: mimeType @Core.ContentDisposition.Filename: fileName;
    status         : String(20) @title: 'Processing Status' enum {
        Uploaded   = 'Uploaded';
        Processing = 'Processing';
        Processed  = 'Processed';
        Failed     = 'Failed';
    } default 'Uploaded';
    chunkCount     : Integer @title: 'Chunk Count' default 0;

    // Association to chunks
    chunks         : Composition of many DocumentChunk
                        on chunks.document = $self;
}

/**
 * Document Chunk - Text chunks extracted from documents
 */
entity DocumentChunk : cuid, managed {
    document       : Association to PolicyDocument;
    policy         : Association to ExpensePolicy;  // Direct reference for easier querying
    chunkIndex     : Integer @title: 'Chunk Index'; // Order of chunk in document
    content        : LargeString @title: 'Chunk Content'; // The actual text content
    contentLength  : Integer @title: 'Content Length';
    pageNumber     : Integer @title: 'Page Number'; // Source page in document
    startPosition  : Integer @title: 'Start Position'; // Character position in document
    endPosition    : Integer @title: 'End Position'; // Character position in document

    // Vector embedding for semantic search
    embedding      : Vector(1536) @title: 'Vector Embedding';
    embeddingGenerated : Boolean @title: 'Embedding Generated';
    embeddingTimestamp : DateTime @title: 'Embedding Generated At';
    embeddingModel : String(100) @title: 'Embedding Model'; // e.g., "text-embedding-3-small"

    // Association to mapped rules
    ruleMappings   : Composition of many ChunkRuleMapping
                        on ruleMappings.chunk = $self;
}

/**
 * Chunk Rule Mapping - Maps chunks to relevant policy rules
 */
entity ChunkRuleMapping : cuid, managed {
    chunk          : Association to DocumentChunk;
    rule           : Association to PolicyRule;
    relevanceScore : Decimal(5, 4) @title: 'Relevance Score'; // 0.0 to 1.0
    mappingType    : String(20) @title: 'Mapping Type' enum {
        Manual    = 'Manual';
        AutoML    = 'AutoML';
        Keyword   = 'Keyword';
        Semantic  = 'Semantic';
    } default 'Manual';
    confidence     : Decimal(5, 4) @title: 'Confidence'; // 0.0 to 1.0
    notes          : String(500) @title: 'Mapping Notes';
}
