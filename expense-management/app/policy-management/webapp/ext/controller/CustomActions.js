sap.ui.define([
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], function(MessageBox, MessageToast) {
    'use strict';

    return {
        onActivatePolicy: function(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oPolicyData = oContext.getObject();

            if (!oPolicyData) {
                MessageBox.error("Please select a policy to activate.");
                return;
            }

            MessageBox.confirm(
                `Are you sure you want to activate policy "${oPolicyData.policyID}"?`,
                {
                    title: "Confirm Activation",
                    onClose: function(sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            this._callAction(oContext, "activatePolicy", oPolicyData.policyID);
                        }
                    }.bind(this)
                }
            );
        },

        onRetirePolicy: function(oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oPolicyData = oContext.getObject();

            if (!oPolicyData) {
                MessageBox.error("Please select a policy to retire.");
                return;
            }

            MessageBox.confirm(
                `Are you sure you want to retire policy "${oPolicyData.policyID}"?`,
                {
                    title: "Confirm Retirement",
                    onClose: function(sAction) {
                        if (sAction === MessageBox.Action.OK) {
                            this._callAction(oContext, "retirePolicy", oPolicyData.policyID);
                        }
                    }.bind(this)
                }
            );
        },

        _callAction: function(oContext, sActionName, sPolicyID) {
            const oModel = oContext.getModel();
            const sPath = oContext.getPath();

            // Show busy indicator
            sap.ui.core.BusyIndicator.show(0);

            // Call the bound action
            oContext.requestObject().then(function() {
                const oOperation = oModel.bindContext(`${sPath}/PolicyService.${sActionName}(...)`);
                oOperation.setParameter("policyID", sPolicyID);

                oOperation.execute().then(
                    function() {
                        sap.ui.core.BusyIndicator.hide();
                        MessageToast.show(`Policy ${sActionName === 'activatePolicy' ? 'activated' : 'retired'} successfully`);

                        // Refresh the binding
                        oContext.refresh();

                        // Refresh the list
                        const oListBinding = oContext.getBinding();
                        if (oListBinding) {
                            oListBinding.refresh();
                        }
                    },
                    function(oError) {
                        sap.ui.core.BusyIndicator.hide();
                        const sErrorMessage = oError.message || "Action failed";
                        MessageBox.error(sErrorMessage);
                    }
                );
            });
        }
    };
});
