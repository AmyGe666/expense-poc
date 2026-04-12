/**
 * Vector Search Service
 *
 * Provides vector similarity search functionality using HANA Cloud Vector Engine
 */

const cds = require('@sap/cds');

class VectorSearchService {
    /**
     * Search for similar rules based on chunk embedding
     *
     * @param {string} chunkEmbedding - Chunk embedding vector (HANA format string)
     * @param {string} policyID - Policy ID to filter rules
     * @param {number} topK - Number of top results to return
     * @param {number} threshold - Minimum similarity score (0-1)
     * @returns {Promise<Array>} - Array of similar rules with similarity scores
     */
    async findSimilarRules(chunkEmbedding, policyID, topK = 5, threshold = 0.7) {
        const { PolicyRule } = cds.entities('expense.management');

        try {
            // Convert embedding array to JSON string for TO_REAL_VECTOR
            // HANA's TO_REAL_VECTOR expects a string like '[0.1, 0.2, ...]'
            const embeddingStr = Array.isArray(chunkEmbedding)
                ? JSON.stringify(chunkEmbedding)
                : chunkEmbedding;

            // First, get ALL rules with their similarity scores (no threshold) for debugging
            const debugQuery = `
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

            const allResults = await cds.run(debugQuery, [
                embeddingStr,  // Pass as JSON string
                policyID
            ]);

            console.log(`\n📊 DEBUG: Query returned ${allResults.length} results`);
            if (allResults.length > 0) {
                console.log('First result raw data:', JSON.stringify(allResults[0], null, 2));
                console.log('First result keys:', Object.keys(allResults[0]));
            }

            console.log(`\n📊 DEBUG: All similarity scores for policy ${policyID}:`);
            allResults.forEach((rule, idx) => {
                // HANA returns UPPERCASE field names
                const ruleID = rule.RULEID || rule.ruleID;
                const category = rule.CATEGORY || rule.category;
                const similarity = rule.SIMILARITY !== undefined ? rule.SIMILARITY : rule.similarity;
                console.log(`  ${idx + 1}. ${ruleID} (${category}): ${(similarity * 100).toFixed(2)}%`);
            });

            // Now apply threshold filter
            const results = allResults
                .map(r => ({
                    ...r,
                    // Normalize to lowercase for consistency
                    ruleID: r.RULEID || r.ruleID,
                    category: r.CATEGORY || r.category,
                    description: r.DESCRIPTION || r.description,
                    similarity: r.SIMILARITY !== undefined ? r.SIMILARITY : r.similarity
                }))
                .filter(r => r.similarity > threshold)
                .slice(0, topK);

            console.log(`\n✅ Found ${results.length} similar rules with similarity > ${(threshold * 100).toFixed(0)}%`);
            if (results.length > 0) {
                console.log(`   Top match: ${results[0].ruleID} with ${(results[0].similarity * 100).toFixed(2)}% similarity`);
            }

            return results;

        } catch (error) {
            console.error('Vector search error:', error);
            throw new Error(`Vector search failed: ${error.message}`);
        }
    }

    /**
     * Search for similar chunks based on query text or embedding
     *
     * @param {string} queryEmbedding - Query embedding vector
     * @param {string} policyID - Policy ID to filter chunks
     * @param {number} topK - Number of results
     * @param {number} threshold - Minimum similarity
     * @returns {Promise<Array>} - Similar chunks
     */
    async findSimilarChunks(queryEmbedding, policyID, topK = 10, threshold = 0.6) {
        const { DocumentChunk } = cds.entities('expense.management');

        try {
            // Convert embedding array to JSON string for TO_REAL_VECTOR
            const embeddingStr = Array.isArray(queryEmbedding)
                ? JSON.stringify(queryEmbedding)
                : queryEmbedding;

            const query = `
                SELECT
                    ID,
                    chunkIndex,
                    content,
                    document_ID,
                    COSINE_SIMILARITY(embedding, TO_REAL_VECTOR(?)) as similarity
                FROM ${DocumentChunk.name}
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

            return results;

        } catch (error) {
            console.error('Chunk search error:', error);
            throw error;
        }
    }

    /**
     * Batch search: Find similar rules for multiple chunks
     *
     * @param {Array} chunks - Array of chunk objects with ID and embedding
     * @param {string} policyID - Policy ID
     * @param {number} topK - Results per chunk
     * @param {number} threshold - Minimum similarity
     * @returns {Promise<Object>} - Map of chunkID -> similar rules
     */
    async batchFindSimilarRules(chunks, policyID, topK = 3, threshold = 0.01) {  // Lower threshold to 1% for testing
        const results = {};

        for (const chunk of chunks) {
            if (!chunk.embedding) {
                console.log(`Skipping chunk ${chunk.ID} - no embedding`);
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
                console.error(`Error processing chunk ${chunk.ID}:`, error);
                results[chunk.ID] = [];
            }
        }

        return results;
    }

    /**
     * Calculate statistics for vector search results
     *
     * @param {Object} searchResults - Results from batchFindSimilarRules
     * @returns {Object} - Statistics
     */
    getSearchStatistics(searchResults) {
        const stats = {
            totalChunks: Object.keys(searchResults).length,
            chunksWithMatches: 0,
            totalMatches: 0,
            avgMatchesPerChunk: 0,
            avgSimilarity: 0
        };

        let totalSimilarity = 0;
        let matchCount = 0;

        for (const chunkID in searchResults) {
            const matches = searchResults[chunkID];
            if (matches.length > 0) {
                stats.chunksWithMatches++;
                stats.totalMatches += matches.length;

                matches.forEach(match => {
                    totalSimilarity += match.similarity;
                    matchCount++;
                });
            }
        }

        if (matchCount > 0) {
            stats.avgSimilarity = totalSimilarity / matchCount;
        }

        if (stats.totalChunks > 0) {
            stats.avgMatchesPerChunk = stats.totalMatches / stats.totalChunks;
        }

        return stats;
    }
}

module.exports = new VectorSearchService();
