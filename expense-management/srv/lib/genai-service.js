/**
 * SAP Generative AI Hub Integration
 *
 * This module provides integration with SAP Generative AI Hub for generating
 * text embeddings using OpenAI models.
 */

const cds = require('@sap/cds');
const xsenv = require('@sap/xsenv');

class GenAIService {
    constructor() {
        this.aiCoreService = null;
        this.credentials = null;
        this.deploymentUrl = null;
        this.token = null;
    }

    /**
     * Initialize the GenAI service with AI Core credentials
     */
    async initialize() {
        try {
            // Get AI Core service binding
            this.aiCoreService = await cds.connect.to('aicore');

            // Get credentials from VCAP_SERVICES
            const services = xsenv.getServices({ aicore: { label: 'aicore' } });
            this.credentials = services.aicore;

            console.log('✅ SAP Generative AI Hub service initialized');
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize GenAI service:', error.message);
            console.log('ℹ️  Make sure aicore service is bound in your deployment');
            return false;
        }
    }

    /**
     * Get OAuth token for AI Core API
     */
    async getToken() {
        if (!this.credentials) {
            throw new Error('GenAI service not initialized. Call initialize() first.');
        }

        try {
            const tokenResponse = await fetch(this.credentials.url + '/oauth/token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Authorization': 'Basic ' + Buffer.from(
                        this.credentials.clientid + ':' + this.credentials.clientsecret
                    ).toString('base64')
                },
                body: 'grant_type=client_credentials'
            });

            if (!tokenResponse.ok) {
                throw new Error(`Token request failed: ${tokenResponse.statusText}`);
            }

            const tokenData = await tokenResponse.json();
            this.token = tokenData.access_token;

            return this.token;
        } catch (error) {
            console.error('Failed to get OAuth token:', error);
            throw error;
        }
    }

    /**
     * Generate embedding vector for text using OpenAI via SAP Generative AI Hub
     *
     * @param {string} text - Text to generate embedding for
     * @param {string} deploymentUrl - Deployment URL (if not provided, uses env EMBEDDING_DEPLOYMENT_URL)
     * @returns {Promise<number[]>} - Embedding vector (1536 dimensions)
     */
    async generateEmbedding(text, deploymentUrl = null) {
        if (!this.aiCoreService) {
            throw new Error('GenAI service not initialized');
        }

        try {
            // Get deployment URL and resource group from environment
            const deployment = deploymentUrl || process.env.EMBEDDING_DEPLOYMENT_URL;
            if (!deployment) {
                throw new Error('EMBEDDING_DEPLOYMENT_URL environment variable is not set');
            }

            const resourceGroup = process.env.AI_RESOURCE_GROUP || 'default';

            // Get fresh token if needed
            if (!this.token) {
                await this.getToken();
            }

            // Call OpenAI embeddings endpoint through SAP GenAI Hub
            // URL format: https://<ai-api-url>/v2/inference/deployments/<deployment-id>/embeddings?api-version=2023-05-15
            const response = await fetch(`${deployment}/embeddings?api-version=2023-05-15`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json',
                    'AI-Resource-Group': resourceGroup
                },
                body: JSON.stringify({
                    input: text
                })
            });

            if (!response.ok) {
                // Token might be expired, retry once with new token
                if (response.status === 401) {
                    console.log('Token expired, refreshing...');
                    await this.getToken();
                    return this.generateEmbedding(text, deploymentUrl);
                }

                const errorText = await response.text();
                throw new Error(`Embedding API failed: ${response.status} ${errorText}`);
            }

            const data = await response.json();

            // OpenAI format: { data: [{ embedding: [...] }] }
            if (data.data && data.data[0] && data.data[0].embedding) {
                return data.data[0].embedding;
            } else {
                throw new Error('Unexpected response format from embedding API');
            }

        } catch (error) {
            console.error('Error generating embedding:', error);
            throw error;
        }
    }

    /**
     * Generate embeddings for multiple texts (batch)
     *
     * @param {string[]} texts - Array of texts
     * @param {string} deploymentUrl - Deployment URL
     * @returns {Promise<number[][]>} - Array of embedding vectors
     */
    async generateEmbeddingsBatch(texts, deploymentUrl = null) {
        const embeddings = [];

        // Process in batches of 10 to avoid rate limits
        const batchSize = 10;
        for (let i = 0; i < texts.length; i += batchSize) {
            const batch = texts.slice(i, i + batchSize);
            const batchResults = await Promise.all(
                batch.map(text => this.generateEmbedding(text, deploymentUrl))
            );
            embeddings.push(...batchResults);

            console.log(`Processed ${Math.min(i + batchSize, texts.length)}/${texts.length} embeddings`);
        }

        return embeddings;
    }

    /**
     * Convert embedding array to HANA REAL_VECTOR format
     *
     * @param {number[]} embedding - Embedding vector array
     * @returns {string} - HANA REAL_VECTOR string format
     */
    embeddingToHanaVector(embedding) {
        // HANA REAL_VECTOR string format: "[val1, val2, val3, ...]"
        // The @sap/hana-client driver will handle the conversion
        return '[' + embedding.join(',') + ']';
    }

    /**
     * Convert HANA REAL_VECTOR to array
     *
     * @param {string} hanaVector - HANA vector string
     * @returns {number[]} - Embedding array
     */
    hanaVectorToArray(hanaVector) {
        if (!hanaVector) return null;

        // Remove brackets and split
        const cleaned = hanaVector.replace(/^\[|\]$/g, '');
        return cleaned.split(',').map(v => parseFloat(v.trim()));
    }
}

// Export singleton instance
module.exports = new GenAIService();
