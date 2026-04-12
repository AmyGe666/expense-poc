using PolicyService as service from '../../srv/policy-service';

annotate service.ExpensePolicy with @(
    Common.SemanticKey: [policyID],
    UI.HeaderInfo: {
        TypeName: 'Expense Policy',
        TypeNamePlural: 'Expense Policies',
        Title: {
            $Type: 'UI.DataField',
            Value: policyID
        },
        Description: {
            $Type: 'UI.DataField',
            Value: description
        }
    },
    UI.SelectionFields: [
        policyID,
        status,
        owner
    ],
    UI.LineItem: [
        {
            $Type: 'UI.DataField',
            Label: 'Policy ID',
            Value: policyID,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Version',
            Value: version
        },
        {
            $Type: 'UI.DataField',
            Label: 'Status',
            Value: status,
            Criticality: statusCriticality,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Effective From',
            Value: effectiveFrom
        },
        {
            $Type: 'UI.DataField',
            Label: 'Effective To',
            Value: effectiveTo
        },
        {
            $Type: 'UI.DataField',
            Label: 'Owner',
            Value: owner
        }
    ],
    UI.Identification: [
        {
            $Type: 'UI.DataFieldForAction',
            Label: 'Activate Policy',
            Action: 'PolicyService.EntityContainer/ExpensePolicy/activate',
            ![@UI.Hidden]: {$edmJson: {$If: [
                {$Eq: [{$Path: 'status'}, 'Active']},
                true,
                false
            ]}}
        },
        {
            $Type: 'UI.DataFieldForAction',
            Label: 'Retire Policy',
            Action: 'PolicyService.EntityContainer/ExpensePolicy/retire',
            ![@UI.Hidden]: {$edmJson: {$If: [
                {$Eq: [{$Path: 'status'}, 'Retired']},
                true,
                false
            ]}}
        }
    ]
);

annotate service.ExpensePolicy with @(
    UI.FieldGroup #GeneralInformation: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'Policy ID',
                Value: policyID
            },
            {
                $Type: 'UI.DataField',
                Label: 'Version',
                Value: version
            },
            {
                $Type: 'UI.DataField',
                Label: 'Status',
                Value: status,
                Criticality: statusCriticality
            },
            {
                $Type: 'UI.DataField',
                Label: 'Owner',
                Value: owner
            }
        ]
    },
    UI.FieldGroup #EffectiveDates: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'Effective From',
                Value: effectiveFrom
            },
            {
                $Type: 'UI.DataField',
                Label: 'Effective To',
                Value: effectiveTo
            }
        ]
    },
    UI.FieldGroup #Description: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'Description',
                Value: description
            }
        ]
    },
    UI.Facets: [
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'GeneralInformationFacet',
            Label: 'General Information',
            Target: '@UI.FieldGroup#GeneralInformation'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'EffectiveDatesFacet',
            Label: 'Effective Dates',
            Target: '@UI.FieldGroup#EffectiveDates'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'DescriptionFacet',
            Label: 'Description',
            Target: '@UI.FieldGroup#Description'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'PolicyRulesFacet',
            Label: 'Policy Rules',
            Target: 'rules/@UI.LineItem'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'PolicyDocumentsFacet',
            Label: 'Policy Documents',
            Target: 'documents/@UI.LineItem'
        }
    ]
);

// Virtual field for status criticality
annotate service.ExpensePolicy with {
    status @Common.ValueList: {
        $Type: 'Common.ValueListType',
        CollectionPath: 'ExpensePolicy',
        Parameters: [
            {
                $Type: 'Common.ValueListParameterInOut',
                LocalDataProperty: status,
                ValueListProperty: 'status'
            }
        ]
    };
};

// Annotations for PolicyRule
annotate service.PolicyRule with @(
    UI.HeaderInfo: {
        TypeName: 'Policy Rule',
        TypeNamePlural: 'Policy Rules',
        Title: {
            $Type: 'UI.DataField',
            Value: ruleID
        },
        Description: {
            $Type: 'UI.DataField',
            Value: description
        }
    },
    UI.LineItem: [
        {
            $Type: 'UI.DataField',
            Label: 'Rule ID',
            Value: ruleID,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Rule Type',
            Value: ruleType
        },
        {
            $Type: 'UI.DataField',
            Label: 'Category',
            Value: category,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'City Tier',
            Value: cityTier
        },
        {
            $Type: 'UI.DataField',
            Label: 'Threshold Value',
            Value: thresholdValue
        },
        {
            $Type: 'UI.DataField',
            Label: 'Severity',
            Value: severity,
            Criticality: severityCriticality,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Weight',
            Value: weight
        }
    ],
    UI.Facets: [
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'RuleDetailsFacet',
            Label: 'Rule Details',
            Target: '@UI.FieldGroup#RuleDetails'
        }
    ],
    UI.FieldGroup #RuleDetails: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'Rule ID',
                Value: ruleID
            },
            {
                $Type: 'UI.DataField',
                Label: 'Rule Type',
                Value: ruleType
            },
            {
                $Type: 'UI.DataField',
                Label: 'Category',
                Value: category
            },
            {
                $Type: 'UI.DataField',
                Label: 'City Tier',
                Value: cityTier
            },
            {
                $Type: 'UI.DataField',
                Label: 'Threshold Value',
                Value: thresholdValue
            },
            {
                $Type: 'UI.DataField',
                Label: 'Severity',
                Value: severity
            },
            {
                $Type: 'UI.DataField',
                Label: 'Weight',
                Value: weight
            },
            {
                $Type: 'UI.DataField',
                Label: 'Description',
                Value: description
            }
        ]
    }
);

// Annotations for PolicyDocument
annotate service.PolicyDocument with @(
    UI.HeaderInfo: {
        TypeName: 'Policy Document',
        TypeNamePlural: 'Policy Documents',
        Title: {
            $Type: 'UI.DataField',
            Value: fileName
        },
        Description: {
            $Type: 'UI.DataField',
            Value: mimeType
        }
    },
    UI.LineItem: [
        {
            $Type: 'UI.DataField',
            Label: 'File Name',
            Value: fileName,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'MIME Type',
            Value: mimeType
        },
        {
            $Type: 'UI.DataField',
            Label: 'File Size',
            Value: fileSize
        },
        {
            $Type: 'UI.DataField',
            Label: 'Text Length',
            Value: textLength
        },
        {
            $Type: 'UI.DataField',
            Label: 'Chunks',
            Value: chunkCount
        },
        {
            $Type: 'UI.DataField',
            Label: 'Uploaded At',
            Value: createdAt
        }
    ]
);
