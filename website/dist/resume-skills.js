// Skill names for the job match, our own list. A term on it counts double:
// it's the kind of word recruiters search on. Grouped only to keep it
// readable; every entry is lower case, written the usual way.
const HARD = `
javascript typescript python java c c++ c# go rust ruby php swift kotlin scala r matlab sql nosql bash shell perl dart elixir haskell lua objective-c julia sas stata vba solidity
html css sass tailwind react angular vue svelte next.js node.js express django flask fastapi spring rails laravel .net asp.net graphql rest grpc websockets redux jquery webpack vite
aws azure google cloud docker kubernetes terraform ansible jenkins github actions gitlab ci/cd linux unix nginx serverless lambda cloudformation helm prometheus grafana datadog splunk new relic
postgresql mysql mongodb redis elasticsearch dynamodb cassandra snowflake bigquery redshift databricks spark hadoop kafka airflow dbt etl data warehouse data modeling data pipelines
machine learning deep learning nlp computer vision pytorch tensorflow scikit-learn keras pandas numpy llm generative ai prompt engineering mlops statistics a/b testing regression forecasting
tableau power bi looker excel google sheets data analysis data visualization sql server oracle sap salesforce hubspot jira confluence asana notion zendesk servicenow workday netsuite quickbooks xero
figma sketch adobe xd photoshop illustrator indesign after effects premiere pro blender framer prototyping wireframing user research usability testing design systems interaction design visual design ux ui accessibility wcag information architecture
seo sem google ads google analytics meta ads content marketing email marketing marketing automation copywriting social media crm lead generation demand generation growth marketing brand strategy market research
financial modeling financial analysis budgeting forecasting accounting gaap ifrs audit tax valuation fp&a variance analysis accounts payable accounts receivable payroll bookkeeping risk management compliance aml kyc
project management agile scrum kanban pmp prince2 lean six sigma product management roadmapping okrs stakeholder management vendor management procurement supply chain logistics inventory management operations
unit testing integration testing test automation selenium cypress playwright jest qa api design microservices system design distributed systems security penetration testing siem soc iso 27001 soc 2 gdpr hipaa
ios android react native flutter swiftui jetpack compose embedded systems firmware fpga verilog cad autocad solidworks revit plc scada
patient care nursing emr ehr epic cerner phlebotomy cpr bls acls clinical research gcp pharmacology triage
sales negotiation account management business development cold calling pipeline management quota forecasting customer success customer support onboarding
recruiting talent acquisition sourcing employee relations hris onboarding training curriculum development instructional design lesson planning classroom management
legal research contract drafting litigation due diligence intellectual property
`;
// The list above is split on spaces, so multi-word names are listed again
// here as whole phrases.
const PHRASES = ['google cloud', 'github actions', 'new relic', 'data warehouse', 'data modeling', 'data pipelines', 'machine learning', 'deep learning', 'computer vision', 'generative ai', 'prompt engineering', 'a/b testing',
  'power bi', 'google sheets', 'data analysis', 'data visualization', 'sql server', 'adobe xd', 'after effects', 'premiere pro', 'user research', 'usability testing', 'design systems', 'interaction design', 'visual design', 'information architecture',
  'google ads', 'google analytics', 'meta ads', 'content marketing', 'email marketing', 'marketing automation', 'social media', 'lead generation', 'demand generation', 'growth marketing', 'brand strategy', 'market research',
  'financial modeling', 'financial analysis', 'fp&a', 'variance analysis', 'accounts payable', 'accounts receivable', 'risk management', 'project management', 'lean six sigma', 'six sigma', 'product management', 'stakeholder management', 'vendor management', 'supply chain', 'inventory management',
  'unit testing', 'integration testing', 'test automation', 'api design', 'system design', 'distributed systems', 'penetration testing', 'iso 27001', 'soc 2', 'react native', 'jetpack compose', 'embedded systems', 'patient care', 'clinical research',
  'account management', 'business development', 'cold calling', 'pipeline management', 'customer success', 'customer support', 'talent acquisition', 'employee relations', 'curriculum development', 'instructional design', 'lesson planning', 'classroom management',
  'legal research', 'contract drafting', 'due diligence', 'intellectual property', 'scikit-learn', 'node.js', 'next.js', 'ci/cd'];
const PHRASE_WORDS = new Set(PHRASES.flatMap((p) => p.split(' ')));
// Words inside a listed phrase stay skills on their own only when they are
// one ("sql" of "sql server"), not when they're generic ("data", "design").
const ALONE = new Set(['sql', 'excel', 'agile', 'scrum', 'seo', 'crm', 'ux', 'ui', 'aws', 'azure', 'docker', 'react', 'python', 'java', 'accessibility', 'figma', 'tableau', 'salesforce', 'statistics', 'forecasting', 'budgeting', 'accounting', 'audit', 'tax', 'compliance', 'security', 'negotiation', 'recruiting', 'sourcing', 'training', 'onboarding', 'litigation', 'nursing', 'triage', 'payroll', 'procurement', 'logistics', 'operations', 'copywriting', 'prototyping', 'wireframing', 'valuation', 'bookkeeping', 'sales']);
export const HARD_SKILLS = new Set([...PHRASES, ...HARD.split(/\s+/).filter((w) => w && (!PHRASE_WORDS.has(w) || ALONE.has(w)))]);
// Words that are also tools: they count only when the ad writes them as a
// name (capitalised mid-sentence, or an unmistakable spelling).
export const EVERYDAY = { go: /golang|\bGo\b/, rails: /ruby on rails|\bRails\b/, next: /next\.?js/i, rest: /\bREST\b|restful/i, spark: /apache spark|pyspark|\bSpark\b/, shell: /\bShell\b|shell script/i, swift: /\bSwift\b/, rust: /\bRust\b/, c: /\bC\b(?![#+])/, r: /\bR\b(?![&])/, excel: /\bExcel\b/, express: /express\.?js|\bExpress\b/, lambda: /aws lambda|\bLambda\b/, epic: /\bEpic\b/, tax: /\btax\b/i, audit: /\baudit/i, training: /\btraining\b/i, operations: /\boperations\b/i, sales: /\bsales\b/i, security: /\bsecurity\b/i };
export const SOFT_SKILLS = new Set(['communication', 'written communication', 'verbal communication', 'leadership', 'collaboration', 'teamwork', 'problem solving', 'problem-solving', 'critical thinking', 'ownership', 'mentoring', 'coaching', 'adaptability', 'time management', 'attention to detail', 'organization', 'organisation', 'prioritization', 'prioritisation', 'presentation', 'presenting', 'public speaking', 'creativity', 'curiosity', 'empathy', 'decision making', 'decision-making', 'conflict resolution', 'relationship building', 'influence', 'storytelling', 'facilitation', 'self-directed', 'autonomy', 'accountability', 'resilience', 'initiative', 'cross-functional', 'customer focus', 'strategic thinking', 'analytical', 'detail-oriented', 'multitasking', 'interpersonal']);
