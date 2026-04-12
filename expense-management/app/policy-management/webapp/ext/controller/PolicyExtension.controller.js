sap.ui.define([
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel"
], function(MessageBox, MessageToast, Fragment, JSONModel) {
    'use strict';

    return {
        /**
         * Upload Document Button Press
         */
        onUploadDocument: function(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oPolicyData = oContext.getObject();

            if (!oPolicyData) {
                MessageBox.error("Cannot upload document. Policy data not found.");
                return;
            }

            this._currentPolicyID = oPolicyData.policyID;
            this._currentPolicyContext = oContext;

            // Load and open upload dialog
            if (!this._uploadDialog) {
                Fragment.load({
                    name: "policymanagement.ext.fragment.UploadDialog",
                    controller: this
                }).then(function(oDialog) {
                    this._uploadDialog = oDialog;
                    this.getView().addDependent(this._uploadDialog);
                    this._uploadDialog.open();
                }.bind(this));
            } else {
                this._uploadDialog.open();
            }
        },

        /**
         * File Change Handler
         */
        onFileChange: function(oEvent) {
            const oFileUploader = oEvent.getSource();
            const file = oEvent.getParameter("files")[0];

            if (file) {
                this._selectedFile = file;
                MessageToast.show(`File selected: ${file.name}`);
            }
        },

        /**
         * Confirm Upload and Process
         */
        onConfirmUpload: async function() {
            if (!this._selectedFile) {
                MessageBox.error("Please select a file to upload.");
                return;
            }

            const that = this;
            const file = this._selectedFile;

            // Read file as base64
            const reader = new FileReader();
            reader.onload = async function(e) {
                try {
                    sap.ui.core.BusyIndicator.show(0);

                    const arrayBuffer = e.target.result;
                    const base64Content = btoa(
                        new Uint8Array(arrayBuffer)
                            .reduce((data, byte) => data + String.fromCharCode(byte), '')
                    );

                    // Step 1: Upload document
                    const uploadResponse = await fetch('/policy/uploadPolicyDocument', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            policyID: that._currentPolicyID,
                            fileName: file.name,
                            content: base64Content,
                            mimeType: file.type || 'text/plain'
                        })
                    });

                    if (!uploadResponse.ok) {
                        throw new Error('Upload failed');
                    }

                    const uploadResult = await uploadResponse.json();
                    const documentID = uploadResult.documentID;

                    // Step 2: Process document into chunks
                    const processResponse = await fetch('/policy/processDocument', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            documentID: documentID,
                            chunkSize: 500,
                            overlapSize: 50
                        })
                    });

                    if (!processResponse.ok) {
                        throw new Error('Processing failed');
                    }

                    const processResult = await processResponse.json();

                    sap.ui.core.BusyIndicator.hide();

                    MessageBox.success(
                        `Document uploaded and processed successfully!\n\n` +
                        `File: ${uploadResult.fileName}\n` +
                        `Chunks created: ${processResult.chunkCount}\n\n` +
                        `You can now use "Rule Mapping" to map chunks to rules.`,
                        {
                            onClose: function() {
                                that._currentPolicyContext.refresh();
                            }
                        }
                    );

                    that._uploadDialog.close();
                    that._selectedFile = null;

                } catch (error) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.error("Upload failed: " + error.message);
                }
            };

            reader.readAsArrayBuffer(file);
        },

        /**
         * Cancel Upload Dialog
         */
        onCancelUpload: function() {
            this._uploadDialog.close();
            this._selectedFile = null;
        },

        /**
         * Rule Mapping Button Press
         */
        onRuleMapping: async function(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oPolicyData = oContext.getObject();

            if (!oPolicyData || !oPolicyData.ID) {
                MessageBox.error("Policy data not found.");
                return;
            }

            try {
                sap.ui.core.BusyIndicator.show(0);

                // Fetch documents for this policy
                const docsResponse = await fetch(
                    `/policy/PolicyDocument?$filter=policy_ID eq ${oPolicyData.ID}&$expand=chunks($expand=ruleMappings($expand=rule))`
                );
                const docsData = await docsResponse.json();

                if (!docsData.value || docsData.value.length === 0) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.information("No documents found. Please upload a document first.");
                    return;
                }

                // Fetch rules for this policy
                const rulesResponse = await fetch(
                    `/policy/PolicyRule?$filter=policy_ID eq ${oPolicyData.ID}`
                );
                const rulesData = await rulesResponse.json();

                sap.ui.core.BusyIndicator.hide();

                // Prepare data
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

                // Create model
                const oMappingModel = new JSONModel({
                    chunks: chunks,
                    rules: rulesData.value || [],
                    policyID: oPolicyData.ID
                });

                // Load and open mapping dialog
                if (!this._mappingDialog) {
                    const oDialog = await Fragment.load({
                        name: "policymanagement.ext.fragment.RuleMappingDialog",
                        controller: this
                    });
                    this._mappingDialog = oDialog;
                    this.getView().addDependent(this._mappingDialog);
                }

                this._mappingDialog.setModel(oMappingModel, "mapping");
                this._mappingDialog.open();

            } catch (error) {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Failed to load mapping data: " + error.message);
            }
        },

        /**
         * Save Rule Mappings
         */
        onSaveMappings: async function() {
            const oModel = this._mappingDialog.getModel("mapping");
            const chunks = oModel.getProperty("/chunks");

            try {
                sap.ui.core.BusyIndicator.show(0);

                let savedCount = 0;

                for (const chunk of chunks) {
                    if (chunk.selectedRules && chunk.selectedRules.length > 0) {
                        // Delete existing mappings for this chunk first
                        const existingMappings = await fetch(
                            `/policy/ChunkRuleMapping?$filter=chunk_ID eq ${chunk.chunkID}`
                        );
                        const existingData = await existingMappings.json();

                        for (const mapping of existingData.value) {
                            await fetch(`/policy/ChunkRuleMapping(${mapping.ID})`, {
                                method: 'DELETE'
                            });
                        }

                        // Create new mappings
                        for (const ruleID of chunk.selectedRules) {
                            const response = await fetch('/policy/mapChunkToRule', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    chunkID: chunk.chunkID,
                                    ruleID: ruleID,
                                    relevanceScore: 1.0,
                                    notes: 'Manually mapped via UI'
                                })
                            });

                            if (response.ok) {
                                savedCount++;
                            }
                        }
                    }
                }

                sap.ui.core.BusyIndicator.hide();

                MessageBox.success(
                    `Successfully saved ${savedCount} chunk-rule mappings!`,
                    {
                        onClose: () => {
                            this._mappingDialog.close();
                            if (this._currentPolicyContext) {
                                this._currentPolicyContext.refresh();
                            }
                        }
                    }
                );

            } catch (error) {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Failed to save mappings: " + error.message);
            }
        },

        /**
         * Cancel Mapping Dialog
         */
        onCancelMapping: function() {
            this._mappingDialog.close();
        },

        /**
         * Handle Rule Selection Change
         */
        onRuleSelectionChange: function(oEvent) {
            const oMultiComboBox = oEvent.getSource();
            const sPath = oMultiComboBox.getBindingContext("mapping").getPath();
            const oModel = this._mappingDialog.getModel("mapping");

            const selectedItems = oMultiComboBox.getSelectedKeys();
            oModel.setProperty(sPath + "/selectedRules", selectedItems);
        },

        /**
         * Get View reference
         */
        getView: function() {
            // Get view from the controller context
            const oExtensionAPI = this.base?.getExtensionAPI?.();
            if (oExtensionAPI) {
                return oExtensionAPI.getRouting().getView();
            }
            // Fallback: try to get from component
            const oComponent = sap.ui.core.Component.getOwnerComponentFor(this);
            if (oComponent) {
                return oComponent.getRootControl();
            }
            return null;
        }
    };
});
