using PolicyService as service from './policy-service';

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
            $Type: 'UI.DataFieldForAction',
            Label: 'Activate Policy',
            Action: 'PolicyService.activate',
            ![@UI.Hidden]: {$edmJson: {$If: [
                {$Eq: [{$Path: 'status'}, 'Active']},
                true,
                false
            ]}}
        },
        {
            $Type: 'UI.DataFieldForAction',
            Label: 'Retire Policy',
            Action: 'PolicyService.retire',
            ![@UI.Hidden]: {$edmJson: {$If: [
                {$Eq: [{$Path: 'status'}, 'Retired']},
                true,
                false
            ]}}
        }
    ],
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
    ],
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
    }
);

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
    ]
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
            Value: status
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
            Label: 'File Size',
            Value: fileSize
        },
        {
            $Type: 'UI.DataField',
            Label: 'Status',
            Value: status,
            ![@UI.Importance]: #High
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
    ],
    UI.Facets: [
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'DocumentInfoFacet',
            Label: 'Document Information',
            Target: '@UI.FieldGroup#DocumentInfo'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'DocumentChunksFacet',
            Label: 'Document Chunks',
            Target: 'chunks/@UI.LineItem'
        }
    ],
    UI.FieldGroup #DocumentInfo: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'File Name',
                Value: fileName
            },
            {
                $Type: 'UI.DataField',
                Label: 'File Size (bytes)',
                Value: fileSize
            },
            {
                $Type: 'UI.DataField',
                Label: 'MIME Type',
                Value: mimeType
            },
            {
                $Type: 'UI.DataField',
                Label: 'Status',
                Value: status
            },
            {
                $Type: 'UI.DataField',
                Label: 'Chunk Count',
                Value: chunkCount
            },
            {
                $Type: 'UI.DataField',
                Label: 'Created At',
                Value: createdAt
            }
        ]
    }
);

// Annotations for DocumentChunk
annotate service.DocumentChunk with @(
    UI.HeaderInfo: {
        TypeName: 'Document Chunk',
        TypeNamePlural: 'Document Chunks',
        Title: {
            $Type: 'UI.DataField',
            Value: chunkIndex
        }
    },
    UI.LineItem: [
        {
            $Type: 'UI.DataField',
            Label: 'Chunk #',
            Value: chunkIndex,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Content Preview',
            Value: content
        },
        {
            $Type: 'UI.DataField',
            Label: 'Length',
            Value: contentLength
        },
        {
            $Type: 'UI.DataField',
            Label: 'Page',
            Value: pageNumber
        }
    ],
    UI.Facets: [
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'ChunkContentFacet',
            Label: 'Chunk Content',
            Target: '@UI.FieldGroup#ChunkContent'
        },
        {
            $Type: 'UI.ReferenceFacet',
            ID: 'RuleMappingsFacet',
            Label: 'Rule Mappings',
            Target: 'ruleMappings/@UI.LineItem'
        }
    ],
    UI.FieldGroup #ChunkContent: {
        $Type: 'UI.FieldGroupType',
        Data: [
            {
                $Type: 'UI.DataField',
                Label: 'Chunk Index',
                Value: chunkIndex
            },
            {
                $Type: 'UI.DataField',
                Label: 'Content',
                Value: content
            },
            {
                $Type: 'UI.DataField',
                Label: 'Content Length',
                Value: contentLength
            },
            {
                $Type: 'UI.DataField',
                Label: 'Page Number',
                Value: pageNumber
            }
        ]
    }
);

// Annotations for ChunkRuleMapping
annotate service.ChunkRuleMapping with @(
    UI.HeaderInfo: {
        TypeName: 'Chunk-Rule Mapping',
        TypeNamePlural: 'Chunk-Rule Mappings'
    },
    UI.LineItem: [
        {
            $Type: 'UI.DataField',
            Label: 'Rule ID',
            Value: rule.ruleID,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Relevance Score',
            Value: relevanceScore,
            ![@UI.Importance]: #High
        },
        {
            $Type: 'UI.DataField',
            Label: 'Mapping Type',
            Value: mappingType
        },
        {
            $Type: 'UI.DataField',
            Label: 'Confidence',
            Value: confidence
        },
        {
            $Type: 'UI.DataField',
            Label: 'Notes',
            Value: notes
        }
    ]
);
