/**
 * Mock GenAI Service for Local Testing
 *
 * This mock service generates random embeddings for local testing
 * without requiring SAP Generative AI Hub connection.
 */

class MockGenAIService {
    constructor() {
        this.initialized = false;
    }

    /**
     * Initialize the mock service
     */
    async initialize() {
        console.log('🧪 MOCK GenAI Service initialized (local testing mode)');
        console.log('⚠️  Using random embeddings - not real OpenAI embeddings');
        this.initialized = true;
        return true;
    }

    /**
     * Generate mock embedding vector
     * Returns a semi-realistic embedding based on text keywords
     */
    async generateEmbedding(text, model = 'text-embedding-ada-002') {
        if (!text || text.trim().length === 0) {
            throw new Error('Text cannot be empty');
        }

        console.log(`🧪 MOCK: Generating embedding for text (${text.length} chars)`);

        // Extract keywords from text to create somewhat meaningful embeddings
        const keywords = this.extractKeywords(text.toLowerCase());

        // Generate base embedding from text hash (for consistency)
        const hash = this.hashCode(text);
        const baseEmbedding = this.generateDeterministicVector(hash, 1536);

        // Add keyword-based components to make similar texts more similar
        const keywordEmbedding = this.generateKeywordVector(keywords, 1536);

        // Blend 30% keyword-based + 70% deterministic
        const embedding = baseEmbedding.map((val, idx) => {
            return val * 0.7 + keywordEmbedding[idx] * 0.3;
        });

        // Normalize to unit vector
        const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
        const normalizedEmbedding = embedding.map(val => val / magnitude);

        // Simulate API delay
        await this.sleep(50);

        return normalizedEmbedding;
    }

    /**
     * Extract keywords from text
     */
    extractKeywords(text) {
        // Common stop words to ignore
        const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those']);

        // Extract words
        const words = text.match(/\b[a-z]+\b/g) || [];

        // Filter and get unique keywords
        const keywords = [...new Set(words.filter(w => w.length > 3 && !stopWords.has(w)))];

        return keywords;
    }

    /**
     * Generate embedding based on keywords
     */
    generateKeywordVector(keywords, dimensions) {
        const vector = new Array(dimensions).fill(0);

        // For each keyword, add a component to specific dimensions
        keywords.forEach(keyword => {
            const keywordHash = this.hashCode(keyword);

            // Use keyword hash to determine which dimensions to activate
            for (let i = 0; i < 10; i++) {
                const idx = (keywordHash + i * 157) % dimensions;
                vector[idx] += 0.1;
            }
        });

        return vector;
    }

    /**
     * Generate embeddings for multiple texts (batch)
     */
    async generateEmbeddingsBatch(texts, model = 'text-embedding-ada-002') {
        console.log(`🧪 MOCK: Batch generating ${texts.length} embeddings`);

        const embeddings = [];
        for (let i = 0; i < texts.length; i++) {
            const embedding = await this.generateEmbedding(texts[i], model);
            embeddings.push(embedding);

            if ((i + 1) % 10 === 0) {
                console.log(`🧪 MOCK: Processed ${i + 1}/${texts.length} embeddings`);
            }
        }

        return embeddings;
    }

    /**
     * Convert embedding array to HANA REAL_VECTOR format
     */
    embeddingToHanaVector(embedding) {
        return `[${embedding.join(',')}]`;
    }

    /**
     * Convert HANA REAL_VECTOR to array
     */
    hanaVectorToArray(hanaVector) {
        if (!hanaVector) return null;
        const cleaned = hanaVector.replace(/^\[|\]$/g, '');
        return cleaned.split(',').map(v => parseFloat(v.trim()));
    }

    // Helper methods

    /**
     * Simple hash function for strings
     */
    hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Generate deterministic vector based on seed
     * Same seed always produces same vector
     */
    generateDeterministicVector(seed, dimensions) {
        const vector = [];
        let currentSeed = seed;

        for (let i = 0; i < dimensions; i++) {
            // Linear congruential generator
            currentSeed = (currentSeed * 1103515245 + 12345) & 0x7fffffff;
            // Normalize to [-1, 1] range
            const value = (currentSeed / 0x7fffffff) * 2 - 1;
            vector.push(value);
        }

        // Normalize vector to unit length (for cosine similarity)
        const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
        return vector.map(val => val / magnitude);
    }

    /**
     * Sleep helper
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Export singleton instance
module.exports = new MockGenAIService();
