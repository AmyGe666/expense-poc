# SAP Fiori Elements + AppRouter 完整配置指南

## 📋 目录
1. [项目结构](#项目结构)
2. [MTA 配置 (mta.yaml)](#mta-配置)
3. [AppRouter 配置](#approuter-配置)
4. [Fiori Elements 配置](#fiori-elements-配置)
5. [CAP 后端配置](#cap-后端配置)
6. [认证授权配置](#认证授权配置)
7. [本地开发配置](#本地开发配置)
8. [部署流程](#部署流程)
9. [常见问题](#常见问题)
10. [最佳实践](#最佳实践)

---

## 项目结构

```
expense-management/
├── app/                           # 前端应用 + AppRouter
│   ├── policy-management/         # Fiori Elements 应用
│   │   ├── webapp/
│   │   │   ├── ext/               # 扩展代码
│   │   │   │   └── ObjectPageExtension.js
│   │   │   ├── i18n/              # 国际化
│   │   │   ├── manifest.json      # 应用配置（关键）
│   │   │   └── index.html         # 入口页面
│   │   └── package.json           # UI 应用依赖（可选）
│   ├── package.json               # AppRouter 依赖（必需）
│   └── xs-app.json                # AppRouter 路由配置（必需）
│
├── srv/                           # CAP 服务
│   ├── policy-service.cds         # Service 定义
│   ├── policy-service.js          # Service 实现
│   └── lib/                       # 业务逻辑
│
├── db/                            # 数据库模型
│   ├── schema.cds
│   └── *.hdbindex                 # HANA 索引
│
├── mta.yaml                       # MTA 多目标应用配置（必需）
├── package.json                   # 根项目依赖（必需）
└── .cdsrc.json                    # CDS 配置（可选）
```

---

## MTA 配置

### mta.yaml - 完整示例

```yaml
_schema-version: '3.1'
ID: expense-management
version: 1.0.0
description: Expense Policy Management Application
parameters:
  enable-parallel-deployments: true

# ========================================
# 构建配置
# ========================================
build-parameters:
  before-all:
    - builder: custom
      commands:
        - npm install --production      # 安装依赖
        - npx -p @sap/cds-dk cds build --production  # CDS 构建

# ========================================
# 模块定义
# ========================================
modules:
  # ------------------------------------
  # 1. AppRouter 模块（前端入口）
  # ------------------------------------
  - name: expense-management-app
    type: approuter.nodejs              # ⭐ AppRouter 类型
    path: app                           # AppRouter 代码路径
    parameters:
      disk-quota: 512M
      memory: 256M
      keep-existing-routes: true        # 保留现有路由
    requires:
      # 认证服务
      - name: expense-management-auth
      # 后端服务（作为 destination）
      - name: srv-api
        group: destinations               # ⭐ 分组为 destinations
        properties:
          name: backend                   # ⭐ destination 名称（xs-app.json 中使用）
          url: ~{srv-url}                 # 后端 URL（从 srv-api 提供）
          forwardAuthToken: true          # ⭐ 转发认证 token

  # ------------------------------------
  # 2. CAP 服务模块（后端）
  # ------------------------------------
  - name: expense-management-srv
    type: nodejs
    path: gen/srv                       # ⭐ 使用构建后的目录
    parameters:
      buildpack: nodejs_buildpack
      memory: 512M
      disk-quota: 1024M
    build-parameters:
      builder: npm                      # 使用 npm 构建
    provides:
      - name: srv-api                   # ⭐ 提供 API 给 AppRouter
        properties:
          srv-url: ${default-url}       # 服务 URL
    requires:
      - name: expense-management-db     # HANA 数据库
      - name: expense-management-auth   # XSUAA 认证
      - name: expense-management-aicore # AI Core 服务（可选）
        properties:
          EMBEDDING_DEPLOYMENT_URL: ~{deployment-url}
          AI_RESOURCE_GROUP: ~{resource-group}

  # ------------------------------------
  # 3. HANA Deployer 模块
  # ------------------------------------
  - name: expense-management-db-deployer
    type: hdb
    path: gen/db                        # ⭐ 使用构建后的目录
    parameters:
      buildpack: nodejs_buildpack
      memory: 256M
      disk-quota: 1024M
    requires:
      - name: expense-management-db

# ========================================
# 资源定义
# ========================================
resources:
  # ------------------------------------
  # HANA Cloud Database
  # ------------------------------------
  - name: expense-management-db
    type: com.sap.xs.hdi-container
    parameters:
      service: hana                     # 服务类型
      service-plan: hdi-shared          # 服务计划
    properties:
      hdi-container-name: ${service-name}

  # ------------------------------------
  # XSUAA (认证授权)
  # ------------------------------------
  - name: expense-management-auth
    type: org.cloudfoundry.existing-service  # 使用现有服务
    parameters:
      service-name: expense-management-uaa   # 已创建的 UAA 服务名

  # 或者新建 XSUAA 服务：
  # - name: expense-management-auth
  #   type: com.sap.xs.uaa-application
  #   parameters:
  #     service: xsuaa
  #     service-plan: application
  #     config:
  #       xsappname: expense-management-${space}
  #       tenant-mode: dedicated
  #       scopes:
  #         - name: "$XSAPPNAME.Display"
  #           description: "Display access"
  #         - name: "$XSAPPNAME.Admin"
  #           description: "Admin access"
  #       role-templates:
  #         - name: Viewer
  #           scope-references:
  #             - "$XSAPPNAME.Display"
  #         - name: Admin
  #           scope-references:
  #             - "$XSAPPNAME.Admin"

  # ------------------------------------
  # SAP AI Core（可选）
  # ------------------------------------
  - name: expense-management-aicore
    type: org.cloudfoundry.existing-service
    parameters:
      service-name: sapai-core-dev
    properties:
      deployment-url: https://api.ai.intprod-eu12.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d201cb74ed940ff1
      resource-group: default
```

### MTA 配置关键点

| 配置项 | 说明 | 注意事项 |
|--------|------|----------|
| `type: approuter.nodejs` | AppRouter 模块类型 | 必须使用此类型 |
| `path: app` | AppRouter 代码路径 | 必须包含 package.json 和 xs-app.json |
| `path: gen/srv` | 后端使用构建后的路径 | 不是 srv，是 gen/srv |
| `group: destinations` | 将后端定义为 destination | AppRouter 必需 |
| `forwardAuthToken: true` | 转发认证 token | 必须设置为 true |
| `builder: npm` | 构建器类型 | 自动执行 npm install |

---

## AppRouter 配置

### 1. app/package.json

```json
{
  "name": "expense-management-app",
  "version": "1.0.0",
  "description": "Application Router for Expense Management",
  "engines": {
    "node": "^18 || ^20"              // ⭐ 指定 Node.js 版本
  },
  "dependencies": {
    "@sap/approuter": "^14"           // ⭐ AppRouter 依赖
  },
  "scripts": {
    "start": "node node_modules/@sap/approuter/approuter.js"  // ⭐ 启动脚本
  }
}
```

### 2. app/xs-app.json - 路由配置

```json
{
  "welcomeFile": "/policy-management/webapp/index.html",  // ⭐ 欢迎页面
  "authenticationMethod": "route",                        // ⭐ 路由级别认证
  "routes": [
    // ------------------------------------
    // 1. 前端静态资源路由
    // ------------------------------------
    {
      "source": "^/policy-management/webapp/(.*)$",       // ⭐ 匹配前端路径
      "target": "$1",                                     // 重写为实际文件路径
      "localDir": "policy-management/webapp",             // ⭐ 本地目录
      "authenticationType": "xsuaa"                       // 需要认证
    },

    // ------------------------------------
    // 2. 后端 OData 服务路由（简化版）
    // ------------------------------------
    {
      "source": "^/policy/(.*)$",                         // 简化的 API 路径
      "target": "/odata/v4/policy/$1",                    // 重定向到完整路径
      "destination": "backend",                           // ⭐ 使用 mta.yaml 中定义的 destination
      "authenticationType": "xsuaa",
      "csrfProtection": true                              // ⭐ 启用 CSRF 保护
    },

    // ------------------------------------
    // 3. 后端 OData 服务路由（完整版）
    // ------------------------------------
    {
      "source": "^/odata/v4/policy/(.*)$",                // 完整的 OData 路径
      "target": "/odata/v4/policy/$1",                    // 保持原路径
      "destination": "backend",                           // ⭐ 使用 backend destination
      "authenticationType": "xsuaa",
      "csrfProtection": true
    }
  ]
}
```

### xs-app.json 配置说明

#### 认证类型（authenticationType）

| 类型 | 说明 | 使用场景 |
|------|------|----------|
| `xsuaa` | 需要 XSUAA 认证 | 受保护的资源 |
| `none` | 无需认证 | 公开资源（如登录页） |
| `route` | 根据路由配置决定 | 混合场景 |

#### 路由匹配规则

```json
{
  "source": "^/policy-management/webapp/(.*)$",
  //         ^ 开头  路径前缀              捕获组
  "target": "$1",
  //         引用捕获组（去掉前缀）
  "localDir": "policy-management/webapp"
  //          本地文件系统路径
}
```

#### Destination vs LocalDir

| 配置 | 用途 | 示例 |
|------|------|------|
| `destination` | 转发到远程后端服务 | OData API 调用 |
| `localDir` | 提供本地静态文件 | HTML/JS/CSS 文件 |

---

## Fiori Elements 配置

### 1. app/policy-management/webapp/manifest.json

```json
{
  "_version": "1.59.0",

  // ========================================
  // 应用基本信息
  // ========================================
  "sap.app": {
    "id": "policymanagement",                 // ⭐ 应用 ID（全局唯一）
    "type": "application",
    "i18n": "i18n/i18n.properties",           // 国际化文件
    "applicationVersion": {
      "version": "1.0.0"
    },
    "title": "{{appTitle}}",                  // 使用 i18n
    "description": "{{appDescription}}",

    // ------------------------------------
    // 数据源配置
    // ------------------------------------
    "dataSources": {
      "mainService": {
        "uri": "/odata/v4/policy/",           // ⭐ OData 服务 URI（相对路径）
        "type": "OData",
        "settings": {
          "odataVersion": "4.0"               // ⭐ OData V4
        }
      }
    }
  },

  // ========================================
  // Cloud 配置
  // ========================================
  "sap.cloud": {
    "public": true,                           // 公开访问
    "service": "expense-management"           // 服务名称
  },

  // ========================================
  // UI 配置
  // ========================================
  "sap.ui": {
    "technology": "UI5",
    "icons": {
      "icon": "sap-icon://business-objects-experience"
    },
    "deviceTypes": {
      "desktop": true,
      "tablet": true,
      "phone": true
    }
  },

  // ========================================
  // UI5 配置
  // ========================================
  "sap.ui5": {
    "flexEnabled": true,                      // 启用 UI Flexibility

    // ------------------------------------
    // 依赖库
    // ------------------------------------
    "dependencies": {
      "minUI5Version": "1.120.0",             // ⭐ 最低 UI5 版本
      "libs": {
        "sap.m": {},                          // 基础库
        "sap.ui.core": {},
        "sap.f": {},                          // Flexible Column Layout
        "sap.ui.comp": {},                    // Smart Controls
        "sap.ui.generic.app": {},
        "sap.ui.table": {},
        "sap.ushell": {},                     // Launchpad
        "sap.fe.templates": {}                // ⭐ Fiori Elements 模板
      }
    },

    // ------------------------------------
    // 内容密度
    // ------------------------------------
    "contentDensities": {
      "compact": true,                        // 紧凑模式
      "cozy": true                            // 舒适模式
    },

    // ------------------------------------
    // 模型配置
    // ------------------------------------
    "models": {
      // i18n 模型
      "i18n": {
        "type": "sap.ui.model.resource.ResourceModel",
        "settings": {
          "bundleName": "policymanagement.i18n.i18n"
        }
      },
      // 默认 OData 模型
      "": {
        "dataSource": "mainService",          // ⭐ 引用 dataSources
        "preload": true,
        "settings": {
          "synchronizationMode": "None",      // 同步模式
          "operationMode": "Server",          // 服务端分页/过滤
          "autoExpandSelect": true,           // ⭐ 自动 $expand/$select
          "earlyRequests": true               // 提前请求元数据
        }
      }
    },

    // ========================================
    // 路由配置（Fiori Elements）
    // ========================================
    "routing": {
      "config": {
        "routerClass": "sap.m.routing.Router",
        "viewType": "XML",
        "async": true
      },

      // ------------------------------------
      // 路由定义
      // ------------------------------------
      "routes": [
        // List Report 路由
        {
          "pattern": ":?query:",              // 根路径 + 可选查询参数
          "name": "ExpensePolicyList",
          "target": "ExpensePolicyList"
        },
        // Object Page 路由
        {
          "pattern": "ExpensePolicy({key}):?query:",  // 带 key 参数
          "name": "ExpensePolicyObjectPage",
          "target": "ExpensePolicyObjectPage"
        }
      ],

      // ------------------------------------
      // 目标定义（Fiori Elements Templates）
      // ------------------------------------
      "targets": {
        // List Report 目标
        "ExpensePolicyList": {
          "type": "Component",
          "id": "ExpensePolicyList",
          "name": "sap.fe.templates.ListReport",    // ⭐ FE 模板
          "options": {
            "settings": {
              "contextPath": "/ExpensePolicy",      // ⭐ 实体集路径
              "variantManagement": "Page",          // 变体管理
              "initialLoad": true,                  // 初始加载数据
              "controlConfiguration": {
                "@com.sap.vocabularies.UI.v1.LineItem": {
                  "tableSettings": {
                    "type": "ResponsiveTable",      // 响应式表格
                    "selectionMode": "None",
                    "selectAll": false
                  },
                  "actions": {}                     // 自定义操作
                }
              },
              "navigation": {
                "ExpensePolicy": {
                  "detail": {
                    "route": "ExpensePolicyObjectPage"  // 导航到详情页
                  }
                }
              }
            }
          }
        },

        // Object Page 目标
        "ExpensePolicyObjectPage": {
          "type": "Component",
          "id": "ExpensePolicyObjectPage",
          "name": "sap.fe.templates.ObjectPage",    // ⭐ FE 模板
          "options": {
            "settings": {
              "editableHeaderContent": false,       // 头部不可编辑
              "contextPath": "/ExpensePolicy",
              "entitySet": "ExpensePolicy",

              // 控件配置
              "controlConfiguration": {
                "documents/@com.sap.vocabularies.UI.v1.LineItem": {
                  "tableSettings": {
                    "type": "ResponsiveTable",
                    "selectionMode": "Multi"
                  },
                  "actions": {
                    "deleteDocument": {
                      "press": "policymanagement.ext.ObjectPageExtension.deleteDocuments",
                      "text": "Delete",
                      "enabled": "{= ${ui>/isEditable} === false && ${internal>selectedContexts}.length > 0 }",
                      "requiresSelection": true
                    }
                  }
                }
              },

              // 内容配置
              "content": {
                "header": {
                  "actions": {
                    "uploadDoc": {
                      "press": "policymanagement.ext.ObjectPageExtension.uploadDoc",  // ⭐ 自定义扩展
                      "text": "Upload Document",
                      "enabled": true
                    },
                    "generateRuleEmbeddings": {
                      "press": "policymanagement.ext.ObjectPageExtension.generateRuleEmbeddings",
                      "text": "Generate Rule Embeddings",
                      "enabled": true
                    },
                    "ruleMapping": {
                      "press": "policymanagement.ext.ObjectPageExtension.ruleMapping",
                      "text": "Rule Mapping",
                      "enabled": true
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },

  // ========================================
  // Fiori 配置
  // ========================================
  "sap.fiori": {
    "registrationIds": [],
    "archeType": "transactional"              // 应用类型
  }
}
```

### 2. app/policy-management/webapp/index.html

```html
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">

    <title>Policy Management</title>

    <!-- UI5 Bootstrap -->
    <script
        id="sap-ui-bootstrap"
        src="https://sapui5.hana.ondemand.com/resources/sap-ui-core.js"
        data-sap-ui-theme="sap_horizon"
        data-sap-ui-resourceroots='{
            "policymanagement": "./"
        }'
        data-sap-ui-oninit="module:sap/ui/core/ComponentSupport"
        data-sap-ui-compatVersion="edge"
        data-sap-ui-async="true"
        data-sap-ui-frameOptions="trusted"
    ></script>
</head>
<body class="sapUiBody sapUiSizeCompact" id="content">
    <!-- Component Container -->
    <div
        data-sap-ui-component
        data-name="policymanagement"
        data-id="container"
        data-settings='{"id" : "policymanagement"}'
    ></div>
</body>
</html>
```

### 3. app/policy-management/webapp/ext/ObjectPageExtension.js

```javascript
sap.ui.define([
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function(MessageToast, MessageBox) {
    'use strict';

    return {
        /**
         * 上传文档
         */
        uploadDoc: function(oEvent) {
            const oExtension = this;
            const oModel = oExtension.getModel();

            // 获取当前 Policy ID
            const oContext = oExtension.getView().getBindingContext();
            const sPolicyID = oContext.getProperty("ID");

            // 创建文件上传对话框
            // ... 实现代码
        },

        /**
         * 生成规则 Embeddings
         */
        generateRuleEmbeddings: function(oEvent) {
            const oExtension = this;
            const oContext = oExtension.getView().getBindingContext();
            const sPolicyID = oContext.getProperty("ID");

            MessageBox.confirm("Generate embeddings for all rules?", {
                onClose: function(sAction) {
                    if (sAction === "OK") {
                        oExtension._callAction(
                            "/odata/v4/policy/generatePolicyRuleEmbeddings",
                            { policyID: sPolicyID }
                        );
                    }
                }
            });
        },

        /**
         * 调用后端 Action
         */
        _callAction: function(url, data) {
            const oExtension = this;

            fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': oExtension._getCsrfToken()  // ⭐ CSRF Token
                },
                body: JSON.stringify(data)
            })
            .then(response => response.json())
            .then(result => {
                MessageToast.show(result.message || "Action completed");
                oExtension.getView().getModel().refresh();
            })
            .catch(error => {
                MessageBox.error("Action failed: " + error.message);
            });
        },

        /**
         * 获取 CSRF Token
         */
        _getCsrfToken: function() {
            // 从 OData Model 获取
            return this.getModel().getSecurityToken();
        }
    };
});
```

---

## CAP 后端配置

### 1. package.json - 根项目

```json
{
  "name": "expense-management",
  "version": "1.0.0",
  "description": "A simple CAP project.",
  "repository": "<Add your repository here>",
  "license": "UNLICENSED",
  "private": true,

  // ========================================
  // 依赖
  // ========================================
  "dependencies": {
    "@sap/cds": "^8",                       // ⭐ CAP 核心
    "@sap/hana-client": "^2",               // ⭐ HANA 客户端
    "@sap/xssec": "^4",                     // ⭐ 安全库
    "@sap/xsenv": "^4",                     // ⭐ 环境变量
    "express": "^4",                        // Web 框架
    "mammoth": "^1.12.0",                   // Word 文档解析（可选）
    "pdf-parse": "^1.1.1",                  // PDF 解析（可选）
    "uuid": "^13.0.0"                       // UUID 生成
  },
  "devDependencies": {
    "sqlite3": "^5"                         // 开发环境数据库
  },

  // ========================================
  // 脚本
  // ========================================
  "scripts": {
    "start": "cds-serve"                    // 本地启动
  },

  // ========================================
  // CDS 配置
  // ========================================
  "cds": {
    "requires": {
      // 数据库配置
      "db": {
        "kind": "hana-cloud",               // ⭐ 生产环境：HANA Cloud
        "[development]": {
          "kind": "sqlite"                  // ⭐ 开发环境：SQLite
        }
      },
      // AI Core 配置（可选）
      "aicore": {
        "kind": "rest",
        "vcap": {
          "label": "aicore",
          "name": "sapai-core-dev"
        }
      }
    },
    "hana": {
      "deploy-format": "hdbtable"           // ⭐ HANA 部署格式
    }
  }
}
```

### 2. srv/policy-service.cds

```cds
using {expense.management as db} from '../db/schema';

/**
 * Policy Service
 */
service PolicyService {
    // ========================================
    // 实体定义
    // ========================================
    @odata.draft.enabled: false
    entity ExpensePolicy as projection on db.ExpensePolicy {
        *,
        virtual null as statusCriticality : Integer,
        virtual null as ruleCount         : Integer
    } actions {
        action activate() returns String;
        action retire()   returns String;
        action uploadDoc() returns String;
        action ruleMapping() returns String;
    };

    @odata.draft.enabled: false
    entity PolicyRule as projection on db.PolicyRule;

    @odata.draft.enabled: false
    entity PolicyDocument as projection on db.PolicyDocument actions {
        action deleteDocument() returns String;
    };

    @odata.draft.enabled: false
    entity DocumentChunk as projection on db.DocumentChunk;

    @odata.draft.enabled: false
    entity ChunkRuleMapping as projection on db.ChunkRuleMapping;

    // ========================================
    // Actions
    // ========================================
    action generatePolicyRuleEmbeddings(
        policyID : UUID
    ) returns {
        policyID : UUID;
        processedCount : Integer;
        successCount : Integer;
        message : String;
    };

    action autoMapAllChunksVector(
        policyID : UUID,
        topK : Integer,
        threshold : Decimal
    ) returns {
        policyID : UUID;
        processedChunks : Integer;
        totalMappings : Integer;
        avgSimilarity : Decimal;
        message : String;
    };

    // ⭐ 调试用
    action inspectEmbeddings(
        policyID : UUID
    ) returns {
        policyID : UUID;
        rules : {
            count : Integer;
            withEmbeddings : Integer;
        };
        chunks : {
            count : Integer;
            withEmbeddings : Integer;
        };
    };
}
```

### 3. .cdsrc.json - CDS 配置（可选）

```json
{
  "fiori": {
    "apps": [
      {
        "id": "policymanagement",
        "name": "Policy Management",
        "path": "app/policy-management"
      }
    ]
  }
}
```

---

## 认证授权配置

### 1. 创建 XSUAA 服务实例

```bash
# 创建 xs-security.json
cat > xs-security.json <<EOF
{
  "xsappname": "expense-management",
  "tenant-mode": "dedicated",
  "scopes": [
    {
      "name": "$XSAPPNAME.Display",
      "description": "Display access"
    },
    {
      "name": "$XSAPPNAME.Admin",
      "description": "Admin access"
    }
  ],
  "role-templates": [
    {
      "name": "Viewer",
      "description": "View policies",
      "scope-references": [
        "$XSAPPNAME.Display"
      ]
    },
    {
      "name": "Admin",
      "description": "Manage policies",
      "scope-references": [
        "$XSAPPNAME.Display",
        "$XSAPPNAME.Admin"
      ]
    }
  ],
  "role-collections": [
    {
      "name": "ExpenseManagement_Viewer",
      "description": "Expense Management Viewer",
      "role-template-references": [
        "$XSAPPNAME.Viewer"
      ]
    },
    {
      "name": "ExpenseManagement_Admin",
      "description": "Expense Management Admin",
      "role-template-references": [
        "$XSAPPNAME.Admin"
      ]
    }
  ]
}
EOF

# 创建服务
cf create-service xsuaa application expense-management-uaa -c xs-security.json
```

### 2. 在 CAP 中使用认证

```javascript
// srv/policy-service.js

module.exports = cds.service.impl(async function () {
    // 需要认证的 action
    this.on('generatePolicyRuleEmbeddings', async (req) => {
        // 检查用户权限
        if (!req.user.is('Admin')) {
            return req.error(403, 'Insufficient permissions');
        }

        // ... 业务逻辑
    });

    // 获取用户信息
    this.before('READ', 'ExpensePolicy', async (req) => {
        console.log('User:', req.user.id);
        console.log('Roles:', req.user.roles);
    });
});
```

---

## 本地开发配置

### 1. 本地运行（无认证）

```bash
# 安装依赖
npm install

# 启动服务（SQLite）
cds watch

# 访问
# - 服务：http://localhost:4004
# - Fiori：http://localhost:4004/policy-management/webapp/index.html
```

### 2. 本地运行（带认证）

```bash
# 安装依赖
npm install

# 启动服务（模拟用户）
cds watch --with-mocks

# 或者使用 hybrid 模式连接 Cloud Foundry
cf login
cds bind -2 expense-management-uaa
cds watch --profile hybrid
```

### 3. default-env.json - 本地环境变量

```json
{
  "VCAP_SERVICES": {
    "xsuaa": [
      {
        "label": "xsuaa",
        "name": "expense-management-uaa",
        "credentials": {
          "clientid": "...",
          "clientsecret": "...",
          "url": "..."
        }
      }
    ],
    "hana": [
      {
        "label": "hana",
        "name": "expense-management-db",
        "credentials": {
          "host": "...",
          "port": "443",
          "user": "...",
          "password": "..."
        }
      }
    ]
  }
}
```

---

## 部署流程

### 1. 构建 MTA

```bash
# 安装 MBT 工具
npm install -g mbt

# 构建
mbt build

# 输出：mta_archives/expense-management_1.0.0.mtar
```

### 2. 部署到 Cloud Foundry

```bash
# 登录
cf login -a https://api.cf.eu12.hana.ondemand.com

# 部署
cf deploy mta_archives/expense-management_1.0.0.mtar

# 查看应用
cf apps

# 查看日志
cf logs expense-management-srv --recent
cf logs expense-management-app --recent
```

### 3. 访问应用

```bash
# 获取 AppRouter URL
cf apps | grep expense-management-app

# 浏览器访问
# https://<app-url>/policy-management/webapp/index.html
```

---

## 常见问题

### 问题 1: "Failed to load UI5 resources"

**原因**：CDN 访问问题或 manifest.json 配置错误

**解决**：
```json
// manifest.json - 检查 UI5 依赖版本
"dependencies": {
  "minUI5Version": "1.120.0",  // 确保版本正确
  "libs": {
    "sap.fe.templates": {}      // 确保包含 FE 模板
  }
}
```

### 问题 2: "Destination 'backend' not found"

**原因**：AppRouter 找不到后端 destination

**检查清单**：
1. ✅ mta.yaml 中定义了 `srv-api` provides
2. ✅ AppRouter requires 中有 `group: destinations`
3. ✅ xs-app.json 中 destination 名称匹配
4. ✅ 重新部署后刷新浏览器

### 问题 3: "401 Unauthorized"

**原因**：认证配置错误

**检查清单**：
1. ✅ xs-app.json 中 `authenticationType: "xsuaa"`
2. ✅ mta.yaml 中 AppRouter requires XSUAA
3. ✅ 用户已分配角色
4. ✅ `forwardAuthToken: true` 设置正确

### 问题 4: "CSRF token validation failed"

**原因**：CSRF token 配置错误

**解决**：
```json
// xs-app.json
{
  "source": "^/odata/v4/policy/(.*)$",
  "destination": "backend",
  "csrfProtection": true  // ⭐ 必须启用
}
```

```javascript
// JavaScript 中获取 token
const csrfToken = this.getModel().getSecurityToken();
fetch(url, {
    headers: {
        'X-CSRF-Token': csrfToken  // ⭐ 必须传递
    }
});
```

### 问题 5: "Service not found"

**原因**：服务路径配置错误

**检查清单**：
1. ✅ manifest.json 中 `uri: "/odata/v4/policy/"`
2. ✅ xs-app.json 中路由匹配 `/odata/v4/policy/`
3. ✅ CAP service 名称为 `PolicyService`
4. ✅ 后端服务正在运行

### 问题 6: "Module build failed"

**原因**：构建配置错误

**解决**：
```yaml
# mta.yaml - 确保构建顺序正确
build-parameters:
  before-all:
    - builder: custom
      commands:
        - npm install --production      # ⭐ 先安装依赖
        - npx -p @sap/cds-dk cds build --production  # ⭐ 再构建

modules:
  - name: expense-management-srv
    path: gen/srv  # ⭐ 使用构建后的路径
```

---

## 最佳实践

### 1. 目录结构规范

```
✅ 推荐结构
app/
  ├── package.json          # AppRouter 依赖
  ├── xs-app.json           # 路由配置
  └── policy-management/    # Fiori 应用
      └── webapp/
          ├── manifest.json
          ├── index.html
          └── ext/          # 扩展代码

❌ 不推荐
app/
  ├── approuter/            # 不要创建子目录
  │   ├── package.json
  │   └── xs-app.json
  └── ui/
      └── policy-management/
```

### 2. 路由配置顺序

```json
// xs-app.json - 路由顺序很重要！
{
  "routes": [
    // 1. 最具体的路由放在前面
    {
      "source": "^/odata/v4/policy/specificAction$",
      "destination": "backend"
    },
    // 2. 通用路由放在后面
    {
      "source": "^/odata/v4/policy/(.*)$",
      "destination": "backend"
    },
    // 3. 静态文件路由可以放在中间
    {
      "source": "^/policy-management/webapp/(.*)$",
      "localDir": "policy-management/webapp"
    }
  ]
}
```

### 3. Destination 命名规范

```yaml
# mta.yaml
requires:
  - name: srv-api
    group: destinations
    properties:
      name: backend           # ⭐ 使用语义化名称
      # 不要用：srv, api, service 等通用名
      # 推荐：backend, cap-service, odata-api
```

### 4. 错误处理

```javascript
// JavaScript Extension
_callAction: async function(url, data) {
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': this._getCsrfToken()
            },
            body: JSON.stringify(data)
        });

        // ⭐ 检查 HTTP 状态
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || 'Action failed');
        }

        const result = await response.json();
        MessageToast.show(result.value?.message || "Success");

    } catch (error) {
        // ⭐ 用户友好的错误提示
        MessageBox.error(
            error.message || "An unexpected error occurred",
            { title: "Error" }
        );
    }
}
```

### 5. 性能优化

```json
// manifest.json - OData 模型优化
"": {
  "dataSource": "mainService",
  "settings": {
    "autoExpandSelect": true,      // ⭐ 自动优化查询
    "operationMode": "Server",     // ⭐ 服务端分页
    "earlyRequests": true,         // ⭐ 提前加载元数据
    "preliminaryContext": true     // ⭐ 快速显示
  }
}
```

### 6. 安全最佳实践

```yaml
# mta.yaml - 生产环境配置
modules:
  - name: expense-management-app
    parameters:
      memory: 256M
      disk-quota: 512M
      health-check-type: http          # ⭐ 健康检查
      health-check-http-endpoint: /    # ⭐ 检查端点
    properties:
      SECURE_SESSION_COOKIE: true      # ⭐ 安全 Cookie
      SESSION_TIMEOUT: 30              # ⭐ 会话超时（分钟）
      CORS_ALLOWORIGIN: []             # ⭐ 禁用 CORS（使用 destination）
```

---

## 快速检查清单

### 部署前检查

- [ ] `mta.yaml` 中所有模块的 path 正确
- [ ] AppRouter requires 包含 XSUAA 和后端 destination
- [ ] `xs-app.json` 中 destination 名称与 mta.yaml 匹配
- [ ] `manifest.json` 中 OData URI 与 xs-app.json 路由匹配
- [ ] 所有依赖已添加到 package.json
- [ ] CDS build 成功（`gen/srv` 和 `gen/db` 存在）
- [ ] XSUAA 服务已创建并绑定
- [ ] HANA 数据库服务已创建

### 部署后检查

- [ ] 所有应用状态为 "started"（`cf apps`）
- [ ] AppRouter 可访问
- [ ] 后端服务可访问（通过 AppRouter）
- [ ] 用户可以登录
- [ ] OData 元数据可访问（`/odata/v4/policy/$metadata`）
- [ ] Fiori 应用可以加载数据
- [ ] 自定义 Actions 正常工作
- [ ] 日志中无错误（`cf logs --recent`）

---

## 总结

### 核心配置文件

| 文件 | 作用 | 关键配置 |
|------|------|----------|
| `mta.yaml` | MTA 部署配置 | modules, resources, destinations |
| `app/package.json` | AppRouter 依赖 | `@sap/approuter` |
| `app/xs-app.json` | 路由规则 | routes, destinations, authentication |
| `manifest.json` | Fiori 应用配置 | dataSources, routing, models |
| `package.json` | CAP 项目配置 | dependencies, cds.requires |

### 关键概念

1. **AppRouter** = 前端网关，处理认证和路由
2. **Destination** = 后端服务的引用，在 mta.yaml 中定义
3. **xs-app.json** = 定义如何将请求路由到 destination 或本地文件
4. **manifest.json** = Fiori Elements 应用的核心配置
5. **forwardAuthToken** = 必须设置为 true，才能将用户 token 传递给后端

### 常见错误原因

1. ❌ Path 使用 `srv` 而不是 `gen/srv`
2. ❌ Destination 名称不匹配
3. ❌ 忘记设置 `forwardAuthToken: true`
4. ❌ 路由顺序错误（具体的在前，通用的在后）
5. ❌ CSRF 保护未启用
6. ❌ OData URI 路径不匹配

---

**文档版本**: 1.0
**最后更新**: 2026-04-12
**作者**: Based on real project experience
**适用场景**: SAP CAP + Fiori Elements + AppRouter on Cloud Foundry
