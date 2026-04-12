sap.ui.define([
    "sap/ui/core/Fragment",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel"
], function(Fragment, MessageBox, MessageToast, JSONModel) {
    'use strict';

    // Helper function to fetch CSRF token
    const fetchCsrfToken = async function() {
        try {
            const response = await fetch('/policy/', {
                method: 'HEAD',
                headers: {
                    'x-csrf-token': 'fetch'
                }
            });
            return response.headers.get('x-csrf-token');
        } catch (error) {
            console.error('Failed to fetch CSRF token:', error);
            throw new Error('Failed to fetch CSRF token');
        }
    };

    return {
        /**
         * Upload Document Action Handler
         */
        uploadDoc: function(oBindingContext, aSelectedContexts) {
            console.log("uploadDoc called!");
            console.log("Binding context:", oBindingContext);

            // Store the extension context
            const oExtension = this;

            // Get the context and data
            if (!oBindingContext) {
                MessageBox.error("No policy context found.");
                return;
            }

            const oPolicyData = oBindingContext.getObject();
            oExtension._currentPolicyID = oPolicyData.policyID;
            oExtension._currentPolicyContext = oBindingContext;

            // Load upload dialog
            if (!oExtension._uploadDialog) {
                Fragment.load({
                    name: "policymanagement.ext.fragment.UploadDialog",
                    controller: oExtension
                }).then(function(oDialog) {
                    oExtension._uploadDialog = oDialog;

                    // Find controls by type
                    let oFileUploader = null;
                    const aContent = oDialog.getContent();

                    if (aContent && aContent.length > 0) {
                        const oVBox = aContent[0];
                        const aItems = oVBox.getItems();

                        // Find FileUploader
                        aItems.forEach(function(oItem) {
                            if (oItem.getMetadata().getName() === "sap.ui.unified.FileUploader") {
                                oFileUploader = oItem;
                            }
                        });
                    }

                    const oBeginButton = oDialog.getBeginButton();
                    const oEndButton = oDialog.getEndButton();

                    console.log("Attaching events...");

                    // Attach events using bind to preserve context
                    if (oFileUploader) {
                        oFileUploader.attachChange(function(oEvent) {
                            console.log("onFileChange called!", oEvent);
                            const file = oEvent.getParameter("files")[0];
                            if (file) {
                                oExtension._selectedFile = file;
                                MessageToast.show(`File selected: ${file.name}`);
                                console.log("File stored:", file.name);
                            }
                        });
                        console.log("FileUploader change event attached");
                    }

                    if (oBeginButton) {
                        oBeginButton.attachPress(function() {
                            console.log("onConfirmUpload called!");
                            console.log("_selectedFile:", oExtension._selectedFile);

                            if (!oExtension._selectedFile) {
                                console.log("No file selected");
                                MessageBox.error("Please select a file to upload.");
                                return;
                            }

                            const file = oExtension._selectedFile;
                            const reader = new FileReader();

                            reader.onload = async function(e) {
                                try {
                                    console.log("File read complete, starting upload...");
                                    sap.ui.core.BusyIndicator.show(0);

                                    const arrayBuffer = e.target.result;
                                    const base64Content = btoa(
                                        new Uint8Array(arrayBuffer)
                                            .reduce((data, byte) => data + String.fromCharCode(byte), '')
                                    );

                                    console.log("Fetching CSRF token...");
                                    const csrfToken = await fetchCsrfToken();
                                    console.log("CSRF token obtained");

                                    console.log("Uploading to server...");
                                    const uploadResponse = await fetch('/policy/uploadPolicyDocument', {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'x-csrf-token': csrfToken
                                        },
                                        body: JSON.stringify({
                                            policyID: oExtension._currentPolicyID,
                                            fileName: file.name,
                                            content: base64Content,
                                            mimeType: file.type || 'text/plain'
                                        })
                                    });

                                    if (!uploadResponse.ok) {
                                        throw new Error('Upload failed');
                                    }
                                    const uploadResult = await uploadResponse.json();
                                    console.log("Upload result:", uploadResult);

                                    console.log("Processing document...");
                                    const processResponse = await fetch('/policy/processDocument', {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'x-csrf-token': csrfToken
                                        },
                                        body: JSON.stringify({
                                            documentID: uploadResult.documentID,
                                            chunkSize: 500,
                                            overlapSize: 50
                                        })
                                    });

                                    if (!processResponse.ok) throw new Error('Processing failed');
                                    const processResult = await processResponse.json();
                                    console.log("Process result:", processResult);

                                    sap.ui.core.BusyIndicator.hide();

                                    MessageBox.success(
                                        `Success!\n\nFile: ${uploadResult.fileName}\nChunks: ${processResult.chunkCount}\n\nYou can now use "Rule Mapping".`,
                                        {
                                            onClose: function() {
                                                oExtension._currentPolicyContext.refresh();
                                            }
                                        }
                                    );

                                    oExtension._uploadDialog.close();
                                    oExtension._selectedFile = null;

                                } catch (error) {
                                    console.error("Upload/Process error:", error);
                                    sap.ui.core.BusyIndicator.hide();
                                    MessageBox.error("Failed: " + error.message);
                                }
                            };

                            console.log("Starting to read file...");
                            reader.readAsArrayBuffer(file);
                        });
                        console.log("BeginButton press event attached");
                    }

                    if (oEndButton) {
                        oEndButton.attachPress(function() {
                            console.log("onCancelUpload called!");
                            oExtension._uploadDialog.close();
                            oExtension._selectedFile = null;
                        });
                        console.log("EndButton press event attached");
                    }

                    console.log("Dialog loaded, events attached, opening...");
                    oDialog.open();
                }).catch(function(error) {
                    console.error("Failed to load dialog:", error);
                    MessageBox.error("Failed to load upload dialog: " + error.message);
                });
            } else {
                console.log("Dialog already exists, opening");
                oExtension._uploadDialog.open();
            }
        },

        /**
         * Rule Mapping Action Handler
         */
        ruleMapping: async function(oBindingContext, aSelectedContexts) {
            console.log("ruleMapping called!");
            console.log("Binding context:", oBindingContext);

            const oExtension = this;

            if (!oBindingContext) {
                MessageBox.error("No policy context found.");
                return;
            }

            const oPolicyData = oBindingContext.getObject();

            if (!oPolicyData || !oPolicyData.ID) {
                MessageBox.error("Policy data not found.");
                return;
            }

            try {
                sap.ui.core.BusyIndicator.show(0);

                // Fetch documents and chunks
                const docsResponse = await fetch(
                    `/policy/PolicyDocument?$filter=policy_ID eq ${oPolicyData.ID}&$expand=chunks($expand=ruleMappings($expand=rule))`
                );
                const docsData = await docsResponse.json();

                if (!docsData.value || docsData.value.length === 0) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.information("No documents found. Please upload a document first.");
                    return;
                }

                // Fetch rules
                const rulesResponse = await fetch(
                    `/policy/PolicyRule?$filter=policy_ID eq ${oPolicyData.ID}`
                );
                const rulesData = await rulesResponse.json();

                sap.ui.core.BusyIndicator.hide();

                // Prepare chunks data
                const chunks = [];
                docsData.value.forEach(doc => {
                    if (doc.chunks && doc.chunks.length > 0) {
                        doc.chunks.forEach(chunk => {
                            chunks.push({
                                chunkID: chunk.ID,
                                documentName: doc.fileName,
                                chunkIndex: chunk.chunkIndex,
                                content: chunk.content,
                                contentLength: chunk.contentLength,
                                selectedRules: chunk.ruleMappings ?
                                    chunk.ruleMappings.map(m => m.rule_ID) : []
                            });
                        });
                    }
                });

                if (chunks.length === 0) {
                    MessageBox.information("No chunks found. Please process documents first.");
                    return;
                }

                console.log("Chunks data:", chunks);
                console.log("Rules data:", rulesData.value);

                // Create model
                const oMappingModel = new JSONModel({
                    chunks: chunks,
                    rules: rulesData.value || []
                });

                // Load mapping dialog
                if (!oExtension._mappingDialog) {
                    const oDialog = await Fragment.load({
                        name: "policymanagement.ext.fragment.RuleMappingDialog",
                        controller: oExtension
                    });
                    oExtension._mappingDialog = oDialog;

                    // Manually attach event handlers
                    const oBeginButton = oDialog.getBeginButton();
                    const oEndButton = oDialog.getEndButton();

                    console.log("Mapping Dialog BeginButton:", oBeginButton);
                    console.log("Mapping Dialog EndButton:", oEndButton);

                    // Attach Save button handler
                    if (oBeginButton) {
                        oBeginButton.attachPress(async function() {
                            console.log("onSaveMappings called!");
                            const oModel = oExtension._mappingDialog.getModel("mapping");
                            const chunks = oModel.getProperty("/chunks");

                            try {
                                sap.ui.core.BusyIndicator.show(0);
                                let savedCount = 0;

                                // Fetch CSRF token once for all operations
                                console.log("Fetching CSRF token...");
                                const csrfToken = await fetchCsrfToken();

                                for (const chunk of chunks) {
                                    if (chunk.selectedRules && chunk.selectedRules.length > 0) {
                                        console.log(`Processing chunk ${chunk.chunkIndex}, selected rules:`, chunk.selectedRules);

                                        // Delete existing mappings
                                        const existingResp = await fetch(
                                            `/policy/ChunkRuleMapping?$filter=chunk_ID eq ${chunk.chunkID}`
                                        );
                                        const existingData = await existingResp.json();

                                        for (const mapping of existingData.value || []) {
                                            await fetch(`/policy/ChunkRuleMapping(${mapping.ID})`, {
                                                method: 'DELETE',
                                                headers: {
                                                    'x-csrf-token': csrfToken
                                                }
                                            });
                                        }

                                        // Create new mappings
                                        for (const ruleID of chunk.selectedRules) {
                                            const response = await fetch('/policy/mapChunkToRule', {
                                                method: 'POST',
                                                headers: {
                                                    'Content-Type': 'application/json',
                                                    'x-csrf-token': csrfToken
                                                },
                                                body: JSON.stringify({
                                                    chunkID: chunk.chunkID,
                                                    ruleID: ruleID,
                                                    relevanceScore: 1.0,
                                                    notes: 'Manually mapped via UI'
                                                })
                                            });

                                            if (response.ok) {
                                                savedCount++;
                                                console.log(`Saved mapping: chunk ${chunk.chunkIndex} -> rule ${ruleID}`);
                                            } else {
                                                console.error(`Failed to save mapping for rule ${ruleID}:`, await response.text());
                                            }
                                        }
                                    }
                                }

                                sap.ui.core.BusyIndicator.hide();

                                MessageBox.success(
                                    `Saved ${savedCount} mappings!`,
                                    {
                                        onClose: () => {
                                            oExtension._mappingDialog.close();
                                            if (oBindingContext) {
                                                oBindingContext.refresh();
                                            }
                                        }
                                    }
                                );

                            } catch (error) {
                                console.error("Save mappings error:", error);
                                sap.ui.core.BusyIndicator.hide();
                                MessageBox.error("Failed to save: " + error.message);
                            }
                        });
                        console.log("Save button event attached");
                    }

                    // Attach Cancel button handler
                    if (oEndButton) {
                        oEndButton.attachPress(function() {
                            console.log("onCancelMapping called!");
                            oExtension._mappingDialog.close();
                        });
                        console.log("Cancel button event attached");
                    }

                    // Find and attach Auto Map button handler
                    const aContent = oDialog.getContent();
                    if (aContent && aContent.length > 0) {
                        const oVBox = aContent[0];
                        const aItems = oVBox.getItems();

                        // Find the Toolbar
                        aItems.forEach(function(oItem) {
                            if (oItem.getMetadata().getName() === "sap.m.Toolbar") {
                                const aToolbarItems = oItem.getContent();
                                aToolbarItems.forEach(function(oToolbarItem) {
                                    if (oToolbarItem.getMetadata().getName() === "sap.m.Button" &&
                                        oToolbarItem.getText() === "Auto Map All Chunks") {
                                        oToolbarItem.attachPress(async function() {
                                            console.log("onAutoMapAllChunks called!");

                                            if (!oExtension._currentPolicyID) {
                                                MessageBox.error("Policy context not found.");
                                                return;
                                            }

                                            try {
                                                // Show confirmation dialog
                                                MessageBox.confirm(
                                                    "This will use AI to automatically map all chunks to the most similar rules based on semantic similarity.\n\n" +
                                                    "Settings:\n" +
                                                    "• Top K: 3 (up to 3 similar rules per chunk)\n" +
                                                    "• Threshold: 0.01 (minimum 1% similarity - LOW for testing with Mock AI)\n\n" +
                                                    "⚠️  Note: Mock AI produces low similarity scores. In production with real AI, use 0.7 threshold.\n\n" +
                                                    "Existing manual mappings will be preserved. Do you want to proceed?",
                                                    {
                                                        title: "Auto-Map Chunks using AI",
                                                        actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
                                                        emphasizedAction: MessageBox.Action.OK,
                                                        onClose: async function(oAction) {
                                                            if (oAction === MessageBox.Action.OK) {
                                                                try {
                                                                    sap.ui.core.BusyIndicator.show(0);

                                                                    console.log("Fetching CSRF token...");
                                                                    const csrfToken = await fetchCsrfToken();

                                                                    console.log("Calling autoMapAllChunksVector API...");

                                                                    // Call the auto-mapping action
                                                                    const response = await fetch('/policy/autoMapAllChunksVector', {
                                                                        method: 'POST',
                                                                        headers: {
                                                                            'Content-Type': 'application/json',
                                                                            'x-csrf-token': csrfToken
                                                                        },
                                                                        body: JSON.stringify({
                                                                            policyID: oExtension._currentPolicyID,
                                                                            topK: 5,
                                                                            threshold: 0.01  // Testing: 1% similarity (lowered for debugging)
                                                                        })
                                                                    });

                                                                    if (!response.ok) {
                                                                        const errorText = await response.text();
                                                                        throw new Error(`Auto-mapping failed: ${response.status} - ${errorText}`);
                                                                    }

                                                                    const result = await response.json();
                                                                    console.log("Auto-mapping result:", result);

                                                                    sap.ui.core.BusyIndicator.hide();

                                                                    // Show success message
                                                                    MessageBox.success(
                                                                        `✅ Auto-mapping completed!\n\n` +
                                                                        `Processed Chunks: ${result.processedChunks || 0}\n` +
                                                                        `Total Mappings Created: ${result.totalMappings || 0}\n` +
                                                                        `Average Similarity: ${((result.avgSimilarity || 0) * 100).toFixed(1)}%\n\n` +
                                                                        `${result.message || ''}`,
                                                                        {
                                                                            title: "Success",
                                                                            onClose: async function() {
                                                                                // Reload mapping data
                                                                                console.log("Refreshing mapping data...");

                                                                                try {
                                                                                    sap.ui.core.BusyIndicator.show(0);

                                                                                    // Re-fetch documents
                                                                                    const docsResponse = await fetch(
                                                                                        `/policy/PolicyDocument?$filter=policy_ID eq ${oExtension._currentPolicyID}&$expand=chunks($expand=ruleMappings($expand=rule))`
                                                                                    );
                                                                                    const docsData = await docsResponse.json();

                                                                                    // Prepare updated chunks
                                                                                    const chunks = [];
                                                                                    docsData.value.forEach(doc => {
                                                                                        if (doc.chunks && doc.chunks.length > 0) {
                                                                                            doc.chunks.forEach(chunk => {
                                                                                                chunks.push({
                                                                                                    chunkID: chunk.ID,
                                                                                                    documentName: doc.fileName,
                                                                                                    chunkIndex: chunk.chunkIndex,
                                                                                                    content: chunk.content,
                                                                                                    contentLength: chunk.contentLength,
                                                                                                    selectedRules: chunk.ruleMappings ?
                                                                                                        chunk.ruleMappings.map(m => m.rule_ID) : []
                                                                                                });
                                                                                            });
                                                                                        }
                                                                                    });

                                                                                    // Update model
                                                                                    const oModel = oExtension._mappingDialog.getModel("mapping");
                                                                                    oModel.setProperty("/chunks", chunks);

                                                                                    sap.ui.core.BusyIndicator.hide();

                                                                                    MessageToast.show("Mapping data refreshed!");
                                                                                    console.log("Updated chunks:", chunks);

                                                                                } catch (error) {
                                                                                    console.error("Failed to refresh:", error);
                                                                                    sap.ui.core.BusyIndicator.hide();
                                                                                    MessageToast.show("Data refresh failed: " + error.message);
                                                                                }
                                                                            }
                                                                        }
                                                                    );

                                                                } catch (error) {
                                                                    console.error("Auto-mapping error:", error);
                                                                    sap.ui.core.BusyIndicator.hide();
                                                                    MessageBox.error(
                                                                        `Failed to auto-map chunks:\n\n${error.message}\n\n` +
                                                                        `Check the console logs for details.`
                                                                    );
                                                                }
                                                            }
                                                        }
                                                    }
                                                );

                                            } catch (error) {
                                                console.error("Auto-mapping setup error:", error);
                                                MessageBox.error("Failed to initialize auto-mapping: " + error.message);
                                            }
                                        });
                                        console.log("Auto Map button event attached");
                                    }
                                });
                            }
                        });
                    }
                }

                // Store policy ID for auto-mapping
                oExtension._currentPolicyID = oPolicyData.ID;
                oExtension._currentPolicyContext = oBindingContext;

                oExtension._mappingDialog.setModel(oMappingModel, "mapping");
                oExtension._mappingDialog.open();

            } catch (error) {
                console.error("Rule mapping error:", error);
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Failed to load mapping data: " + error.message);
            }
        },

        /**
         * File Change Handler
         */
        onFileChange: function(oEvent) {
            console.log("onFileChange called!", oEvent);
            const oExtension = this;
            const file = oEvent.getParameter("files")[0];
            if (file) {
                oExtension._selectedFile = file;
                MessageToast.show(`File selected: ${file.name}`);
                console.log("File stored:", file.name);
            }
        },

        /**
         * Confirm Upload
         */
        onConfirmUpload: function() {
            console.log("onConfirmUpload called!");
            console.log("this:", this);
            console.log("_selectedFile:", this._selectedFile);

            const oExtension = this;

            if (!oExtension._selectedFile) {
                console.log("No file selected");
                MessageBox.error("Please select a file to upload.");
                return;
            }

            const file = oExtension._selectedFile;
            const reader = new FileReader();

            reader.onload = async function(e) {
                try {
                    console.log("File read complete, starting upload...");
                    sap.ui.core.BusyIndicator.show(0);

                    const arrayBuffer = e.target.result;
                    const base64Content = btoa(
                        new Uint8Array(arrayBuffer)
                            .reduce((data, byte) => data + String.fromCharCode(byte), '')
                    );

                    console.log("Fetching CSRF token...");
                    const csrfToken = await fetchCsrfToken();
                    console.log("CSRF token obtained");

                    console.log("Uploading to server...");
                    // Upload
                    const uploadResponse = await fetch('/policy/uploadPolicyDocument', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-csrf-token': csrfToken
                        },
                        body: JSON.stringify({
                            policyID: oExtension._currentPolicyID,
                            fileName: file.name,
                            content: base64Content,
                            mimeType: file.type || 'text/plain'
                        })
                    });

                    if (!uploadResponse.ok) {
                        throw new Error('Upload failed');
                    }
                    const uploadResult = await uploadResponse.json();
                    console.log("Upload result:", uploadResult);

                    console.log("Processing document...");
                    // Process
                    const processResponse = await fetch('/policy/processDocument', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-csrf-token': csrfToken
                        },
                        body: JSON.stringify({
                            documentID: uploadResult.documentID,
                            chunkSize: 500,
                            overlapSize: 50
                        })
                    });

                    if (!processResponse.ok) throw new Error('Processing failed');
                    const processResult = await processResponse.json();
                    console.log("Process result:", processResult);

                    sap.ui.core.BusyIndicator.hide();

                    MessageBox.success(
                        `Success!\n\nFile: ${uploadResult.fileName}\nChunks: ${processResult.chunkCount}\n\nYou can now use "Rule Mapping".`,
                        {
                            onClose: function() {
                                oExtension._currentPolicyContext.refresh();
                            }
                        }
                    );

                    oExtension._uploadDialog.close();
                    oExtension._selectedFile = null;

                } catch (error) {
                    console.error("Upload/Process error:", error);
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.error("Failed: " + error.message);
                }
            };

            console.log("Starting to read file...");
            reader.readAsArrayBuffer(file);
        },

        /**
         * Cancel Upload
         */
        onCancelUpload: function() {
            console.log("onCancelUpload called!");
            const oExtension = this;
            oExtension._uploadDialog.close();
            oExtension._selectedFile = null;
        },

        /**
         * Save Mappings
         */
        onSaveMappings: async function() {
            const oExtension = this;
            const oModel = oExtension._mappingDialog.getModel("mapping");
            const chunks = oModel.getProperty("/chunks");

            try {
                sap.ui.core.BusyIndicator.show(0);
                let savedCount = 0;

                // Fetch CSRF token once for all operations
                console.log("Fetching CSRF token...");
                const csrfToken = await fetchCsrfToken();

                for (const chunk of chunks) {
                    if (chunk.selectedRules && chunk.selectedRules.length > 0) {
                        // Delete existing
                        const existingResp = await fetch(
                            `/policy/ChunkRuleMapping?$filter=chunk_ID eq ${chunk.chunkID}`
                        );
                        const existingData = await existingResp.json();

                        for (const mapping of existingData.value) {
                            await fetch(`/policy/ChunkRuleMapping(${mapping.ID})`, {
                                method: 'DELETE',
                                headers: {
                                    'x-csrf-token': csrfToken
                                }
                            });
                        }

                        // Create new
                        for (const ruleID of chunk.selectedRules) {
                            const response = await fetch('/policy/mapChunkToRule', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                    'x-csrf-token': csrfToken
                                },
                                body: JSON.stringify({
                                    chunkID: chunk.chunkID,
                                    ruleID: ruleID,
                                    relevanceScore: 1.0,
                                    notes: 'Manually mapped via UI'
                                })
                            });

                            if (response.ok) savedCount++;
                        }
                    }
                }

                sap.ui.core.BusyIndicator.hide();

                MessageBox.success(
                    `Saved ${savedCount} mappings!`,
                    {
                        onClose: () => {
                            oExtension._mappingDialog.close();
                            if (oExtension._currentPolicyContext) {
                                oExtension._currentPolicyContext.refresh();
                            }
                        }
                    }
                );

            } catch (error) {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Failed to save: " + error.message);
            }
        },

        /**
         * Cancel Mapping
         */
        onCancelMapping: function() {
            const oExtension = this;
            oExtension._mappingDialog.close();
        },

        /**
         * Rule Selection Change
         */
        onRuleSelectionChange: function(oEvent) {
            const oExtension = this;
            const oMultiComboBox = oEvent.getSource();
            const sPath = oMultiComboBox.getBindingContext("mapping").getPath();
            const oModel = oExtension._mappingDialog.getModel("mapping");
            const selectedItems = oMultiComboBox.getSelectedKeys();
            oModel.setProperty(sPath + "/selectedRules", selectedItems);
        },

        /**
         * Generate Rule Embeddings Action Handler
         */
        generateRuleEmbeddings: function(oBindingContext, aSelectedContexts) {
            console.log("generateRuleEmbeddings called!");

            const oExtension = this;

            // Get the context and data
            if (!oBindingContext) {
                MessageBox.error("No policy context found.");
                return;
            }

            const oPolicyData = oBindingContext.getObject();
            const policyID = oPolicyData.ID;

            // Show confirmation dialog
            MessageBox.confirm(
                "This will generate AI embeddings for all rules in this policy.\n\n" +
                "⚠️  This operation:\n" +
                "• Will call OpenAI API for each rule\n" +
                "• May take a few minutes depending on the number of rules\n" +
                "• Is required before using auto-mapping\n\n" +
                "Do you want to proceed?",
                {
                    title: "Generate Rule Embeddings",
                    actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
                    emphasizedAction: MessageBox.Action.OK,
                    onClose: async function(oAction) {
                        if (oAction === MessageBox.Action.OK) {
                            try {
                                sap.ui.core.BusyIndicator.show(0);

                                console.log("Fetching CSRF token...");
                                const csrfToken = await fetchCsrfToken();

                                console.log("Calling generatePolicyRuleEmbeddings API...");

                                // Call the embedding generation action
                                const response = await fetch('/policy/generatePolicyRuleEmbeddings', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                        'x-csrf-token': csrfToken
                                    },
                                    body: JSON.stringify({
                                        policyID: policyID
                                    })
                                });

                                if (!response.ok) {
                                    const errorData = await response.json();
                                    throw new Error(`API Error: ${response.status} - ${JSON.stringify(errorData)}`);
                                }

                                const result = await response.json();
                                console.log("Embedding generation result:", result);

                                sap.ui.core.BusyIndicator.hide();

                                // Show success message
                                MessageBox.success(
                                    `Successfully generated embeddings!\n\n` +
                                    `✅ Processed: ${result.totalRules} rules\n` +
                                    `✅ Success: ${result.successCount} rules\n` +
                                    `⏱️  Time: ${result.processingTime}\n\n` +
                                    `You can now use the Auto-Map feature.`,
                                    {
                                        title: "Embeddings Generated"
                                    }
                                );

                            } catch (error) {
                                console.error("Generate embeddings error:", error);
                                sap.ui.core.BusyIndicator.hide();
                                MessageBox.error(
                                    `Failed to generate embeddings:\n\n${error.message}\n\n` +
                                    `Check the console logs for details.`
                                );
                            }
                        }
                    }
                }
            );
        },

        /**
         * Delete Selected Documents Action Handler
         */
        deleteDocuments: function(oBindingContext, aSelectedContexts) {
            console.log("deleteDocuments called!");
            console.log("Selected contexts:", aSelectedContexts);

            if (!aSelectedContexts || aSelectedContexts.length === 0) {
                MessageBox.error("Please select at least one document to delete.");
                return;
            }

            const oExtension = this;
            const documentCount = aSelectedContexts.length;
            const documentNames = aSelectedContexts.map(ctx => ctx.getObject().fileName).join(", ");

            // Show confirmation dialog
            MessageBox.confirm(
                `Are you sure you want to delete ${documentCount} document(s)?\n\n` +
                `Documents:\n${documentNames}\n\n` +
                `⚠️  This will also delete:\n` +
                `• All document chunks\n` +
                `• All chunk-rule mappings\n` +
                `• All embeddings\n\n` +
                `This action cannot be undone.`,
                {
                    title: "Delete Documents",
                    actions: [MessageBox.Action.DELETE, MessageBox.Action.CANCEL],
                    emphasizedAction: MessageBox.Action.DELETE,
                    onClose: async function(oAction) {
                        if (oAction === MessageBox.Action.DELETE) {
                            try {
                                sap.ui.core.BusyIndicator.show(0);

                                console.log("Fetching CSRF token...");
                                const csrfToken = await fetchCsrfToken();

                                let successCount = 0;
                                let errorCount = 0;

                                // Delete each document
                                for (const context of aSelectedContexts) {
                                    try {
                                        const documentData = context.getObject();
                                        const documentID = documentData.ID;

                                        console.log(`Deleting document: ${documentData.fileName} (${documentID})`);

                                        // Call the deleteDocument bound action
                                        const response = await fetch(`/policy/PolicyDocument(${documentID})/deleteDocument`, {
                                            method: 'POST',
                                            headers: {
                                                'Content-Type': 'application/json',
                                                'x-csrf-token': csrfToken
                                            }
                                        });

                                        if (!response.ok) {
                                            throw new Error(`Failed to delete ${documentData.fileName}`);
                                        }

                                        successCount++;
                                        console.log(`✅ Deleted: ${documentData.fileName}`);

                                    } catch (error) {
                                        console.error("Error deleting document:", error);
                                        errorCount++;
                                    }
                                }

                                sap.ui.core.BusyIndicator.hide();

                                // Show result message
                                if (errorCount === 0) {
                                    MessageBox.success(
                                        `Successfully deleted ${successCount} document(s)!`,
                                        {
                                            title: "Delete Complete",
                                            onClose: function() {
                                                // Refresh the table
                                                if (oBindingContext) {
                                                    oBindingContext.refresh();
                                                }
                                            }
                                        }
                                    );
                                } else {
                                    MessageBox.warning(
                                        `Deleted ${successCount} document(s).\n` +
                                        `Failed to delete ${errorCount} document(s).`,
                                        {
                                            title: "Delete Completed with Errors"
                                        }
                                    );
                                }

                            } catch (error) {
                                console.error("Delete documents error:", error);
                                sap.ui.core.BusyIndicator.hide();
                                MessageBox.error(
                                    `Failed to delete documents:\n\n${error.message}\n\n` +
                                    `Check the console logs for details.`
                                );
                            }
                        }
                    }
                }
            );
        }
    };
});
