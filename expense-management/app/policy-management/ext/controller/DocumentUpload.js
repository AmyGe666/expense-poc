sap.ui.define([
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment"
], function(MessageBox, MessageToast, Fragment) {
    'use strict';

    return {
        /**
         * Upload Policy Document
         */
        onUploadDocument: function(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oPolicyData = oContext.getObject();

            if (!oPolicyData) {
                MessageBox.error("Cannot upload document. Policy data not found.");
                return;
            }

            // Create file uploader dialog
            if (!this._uploadDialog) {
                Fragment.load({
                    name: "policymanagement.ext.fragment.UploadDialog",
                    controller: this
                }).then(function(oDialog) {
                    this._uploadDialog = oDialog;
                    this._uploadDialog.setModel(oContext.getModel());
                    this._uploadDialog.open();
                }.bind(this));
            } else {
                this._uploadDialog.open();
            }

            // Store policy context
            this._currentPolicyID = oPolicyData.policyID;
            this._currentPolicyContext = oContext;
        },

        /**
         * Handle file upload
         */
        onFileChange: function(oEvent) {
            const oFileUploader = oEvent.getSource();
            const oFile = oEvent.getParameter("files")[0];

            if (!oFile) {
                return;
            }

            this._selectedFile = oFile;
            this._selectedFileName = oFile.name;

            MessageToast.show(`File selected: ${oFile.name}`);
        },

        /**
         * Confirm and upload file
         */
        onConfirmUpload: async function() {
            if (!this._selectedFile) {
                MessageBox.error("Please select a file to upload.");
                return;
            }

            const that = this;
            const reader = new FileReader();

            reader.onload = async function(e) {
                const arrayBuffer = e.target.result;
                const base64Content = btoa(
                    new Uint8Array(arrayBuffer)
                        .reduce((data, byte) => data + String.fromCharCode(byte), '')
                );

                try {
                    sap.ui.core.BusyIndicator.show(0);

                    // Call upload action
                    const oModel = that._currentPolicyContext.getModel();
                    const sActionPath = "/policy/uploadPolicyDocument";

                    const response = await fetch(sActionPath, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            policyID: that._currentPolicyID,
                            fileName: that._selectedFileName,
                            content: base64Content,
                            mimeType: that._selectedFile.type
                        })
                    });

                    if (!response.ok) {
                        throw new Error('Upload failed');
                    }

                    const result = await response.json();

                    sap.ui.core.BusyIndicator.hide();

                    MessageBox.success(
                        result.message || "Document uploaded successfully!",
                        {
                            onClose: function() {
                                // Ask if user wants to process the document
                                MessageBox.confirm(
                                    "Document uploaded. Do you want to process it into chunks now?",
                                    {
                                        onClose: function(sAction) {
                                            if (sAction === MessageBox.Action.OK) {
                                                that.processDocument(result.documentID);
                                            } else {
                                                // Refresh the page
                                                that._currentPolicyContext.refresh();
                                            }
                                        }
                                    }
                                );
                            }
                        }
                    );

                    // Close dialog
                    if (that._uploadDialog) {
                        that._uploadDialog.close();
                    }

                } catch (error) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.error("Upload failed: " + error.message);
                }
            };

            reader.readAsArrayBuffer(this._selectedFile);
        },

        /**
         * Cancel upload dialog
         */
        onCancelUpload: function() {
            if (this._uploadDialog) {
                this._uploadDialog.close();
            }
            this._selectedFile = null;
            this._selectedFileName = null;
        },

        /**
         * Process document into chunks
         */
        processDocument: async function(documentID) {
            try {
                sap.ui.core.BusyIndicator.show(0);

                const response = await fetch("/policy/processDocument", {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        documentID: documentID,
                        chunkSize: 500,
                        overlapSize: 50
                    })
                });

                if (!response.ok) {
                    throw new Error('Processing failed');
                }

                const result = await response.json();

                sap.ui.core.BusyIndicator.hide();

                MessageBox.success(
                    result.message || `${result.chunkCount} chunks created!`,
                    {
                        onClose: () => {
                            // Ask if user wants to auto-map chunks to rules
                            MessageBox.confirm(
                                "Do you want to automatically map chunks to rules based on keywords?",
                                {
                                    onClose: (sAction) => {
                                        if (sAction === MessageBox.Action.OK) {
                                            this.autoMapChunks(documentID);
                                        } else {
                                            // Refresh
                                            this._currentPolicyContext.refresh();
                                        }
                                    }
                                }
                            );
                        }
                    }
                );

            } catch (error) {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Processing failed: " + error.message);
            }
        },

        /**
         * Auto-map chunks to rules
         */
        autoMapChunks: async function(documentID) {
            try {
                sap.ui.core.BusyIndicator.show(0);

                const response = await fetch("/policy/autoMapChunksToRules", {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        documentID: documentID
                    })
                });

                if (!response.ok) {
                    throw new Error('Auto-mapping failed');
                }

                const result = await response.json();

                sap.ui.core.BusyIndicator.hide();

                MessageBox.success(
                    result.message || `${result.mappingCount} mappings created!`,
                    {
                        onClose: () => {
                            // Refresh the page
                            this._currentPolicyContext.refresh();
                        }
                    }
                );

            } catch (error) {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.error("Auto-mapping failed: " + error.message);
            }
        }
    };
});
