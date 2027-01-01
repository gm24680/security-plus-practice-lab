// IDs are stable across sessions. Each choice travels with its own rationale.
// The first choice is the key in source. Quiz sessions randomize all four positions.
export const domains = {
 '1': {title:'General Security Concepts',weight:12},
 '2': {title:'Threats, Vulnerabilities, and Mitigations',weight:22},
 '3': {title:'Security Architecture',weight:18},
 '4': {title:'Security Operations',weight:28},
 '5': {title:'Security Program Management and Oversight',weight:20}
};
export const topics = [
  ['vuln','2.3','Supply chain, mobile & more','workflow','orange','Block 4','Supply chain, configuration, mobile devices, cryptographic weaknesses and zero-days'],
  ['indicators','2.4','Indicators of malicious activity','radar','rose','','Malware, network events, authentication and application indicators'],
  ['mitigate','2.5','Mitigation techniques','shield','indigo','','Segmentation, access controls, hardening and isolation'],
  ['models','3.1','Architecture models','layers','violet','','Cloud, responsibility, infrastructure as code and isolation'],
  ['secure','3.2','Securing infrastructure','server','blue','','Zones, network appliances, failure modes and secure communication'],
  ['data','3.3','Protecting data','key','teal','','Data states, classification, masking and geographic limits'],
  ['recovery','3.4','Resilience & recovery','missed','orange','','High availability, alternate sites, testing, backups and power'],
  ['hardening','4.1','Security techniques','shield','blue','','Baselines, mobile, wireless and application security'],
  ['assets','4.2','Asset management','layers','teal','','Inventory, ownership, retention and disposal'],
  ['vulnmgmt','4.3','Vulnerability management','target','violet','','Findings, priorities, remediation and verification'],
  ['monitor','4.4','Security monitoring','progress','orange','','Alerting, telemetry, correlation and tuning'],
  ['enterprise','4.5','Enterprise security','server','indigo','','Email authentication, data protection and endpoint controls'],
  ['iam','4.6','Identity & access management','key','pink','','Access models, authentication, federation and privileges'],
  ['automate','4.7','Automation & orchestration','workflow','teal','','Workflows, guardrails and integration risks'],
  ['response','4.8','Incident response','shield','rose','','Response phases, exercises and evidence handling'],
  ['sources','4.9','Security data sources','radar','blue','','Logs, packet captures and metadata'],
  ['govern','5.1','Security governance','book','violet','','Policies, standards, procedures and data roles'],
  ['risk','5.2','Risk management','progress','orange','','Loss estimates, risk treatment and business impact'],
  ['vendor','5.3','Third-party risk','user','teal','','Vendor assessment, agreements and monitoring'],
  ['compliance','5.4','Compliance & privacy','shield','blue','','Privacy responsibilities, reporting and consequences'],
  ['audits','5.5','Audits & assessments','target','rose','','Independent reviews, attestations and assessment types'],
  ['awareness','5.6','Security awareness','globe','indigo','','Reporting, training, behavior and remote work'],
  ['app','2.3','Application vulnerabilities','code','violet','Block 1','Memory injection, buffer overflows, race conditions and malicious updates'],
  ['web','2.3','OS & web vulnerabilities','globe','blue','Block 2','Operating systems, SQL injection and cross-site scripting'],
  ['infra','2.3','Hardware, VMs & cloud','server','teal','Block 3','Firmware, legacy devices, VM isolation and cloud applications'],
  ['controls','1.1','Security controls','shield','mint','','Control categories and functions'],
  ['concepts','1.2','Security concepts','layers','orange','','CIA, AAA, Zero Trust and gap analysis'],
  ['change','1.3','Change management','workflow','rose','','Approvals, dependencies and rollback planning'],
  ['crypto','1.4','Cryptographic solutions','key','indigo','','Encryption, hashing, signatures and certificates'],
  ['actors','2.1','Threat actors','user','pink','','Actor attributes and motivations'],
  ['vectors','2.2','Threat vectors & attack surfaces','radar','sky','','Delivery channels and social engineering']
].map(([id,objective,name,icon,color,block,description])=>({id,objective,name,icon,color,block,description}));
topics.sort((a,b)=>a.objective.localeCompare(b.objective)||a.block.localeCompare(b.block));
export const objectives = Object.fromEntries([...topics].sort((a,b)=>a.objective.localeCompare(b.objective)).map(t=>[t.objective,t.block?'Types of vulnerabilities':t.name]));
export const bank = [];
function q(id,concept,prompt,...pairs) {
  const topic=id.split('-')[0];
  const choices=pairs.map(s=>{const [text,why]=s.split('|');return {text,why}});
  bank.push({id,topic,objective:topics.find(t=>t.id===topic).objective,concept,prompt,choices,answer:0});
}

// Generate sample drills from topic metadata only.
const ids = ["app-01", "app-02", "app-03", "app-04", "app-05", "app-06", "app-07", "app-08", "app-09", "app-10", "web-01", "web-02", "web-03", "web-04", "web-05", "web-06", "web-07", "web-08", "web-09", "web-10", "web-11", "web-12", "infra-01", "infra-02", "infra-03", "infra-04", "infra-05", "infra-06", "infra-07", "infra-08", "controls-01", "controls-02", "controls-03", "controls-04", "concepts-01", "concepts-02", "concepts-03", "concepts-04", "concepts-05", "concepts-06", "change-01", "change-02", "change-03", "change-04", "crypto-01", "crypto-02", "crypto-03", "crypto-04", "crypto-05", "crypto-06", "crypto-07", "actors-01", "actors-02", "actors-03", "actors-04", "vectors-01", "vectors-02", "vectors-03", "vectors-04", "vectors-05", "vuln-01", "vuln-02", "vuln-03", "vuln-04", "vuln-05", "indicators-01", "indicators-02", "indicators-03", "indicators-04", "indicators-05", "indicators-06", "indicators-07", "indicators-08", "indicators-09", "indicators-10", "mitigate-01", "mitigate-02", "mitigate-03", "mitigate-04", "mitigate-05", "models-01", "models-02", "models-03", "models-04", "models-05", "models-06", "secure-01", "secure-02", "secure-03", "secure-04", "secure-05", "secure-06", "data-01", "data-02", "data-03", "data-04", "data-05", "recovery-01", "recovery-02", "recovery-03", "recovery-04", "recovery-05", "recovery-06", "hardening-01", "hardening-02", "hardening-03", "hardening-04", "hardening-05", "hardening-06", "assets-01", "assets-02", "assets-03", "assets-04", "vulnmgmt-01", "vulnmgmt-02", "vulnmgmt-03", "vulnmgmt-04", "vulnmgmt-05", "monitor-01", "monitor-02", "monitor-03", "monitor-04", "enterprise-01", "enterprise-02", "enterprise-03", "enterprise-04", "enterprise-05", "enterprise-06", "iam-01", "iam-02", "iam-03", "iam-04", "iam-05", "iam-06", "automate-01", "automate-02", "automate-03", "automate-04", "response-01", "response-02", "response-03", "response-04", "response-05", "sources-01", "sources-02", "sources-03", "sources-04", "sources-05", "govern-01", "govern-02", "govern-03", "govern-04", "govern-05", "risk-01", "risk-02", "risk-03", "risk-04", "risk-05", "risk-06", "risk-07", "vendor-01", "vendor-02", "vendor-03", "vendor-04", "vendor-05", "vendor-06", "compliance-01", "compliance-02", "compliance-03", "compliance-04", "audits-01", "audits-02", "audits-03", "audits-04", "audits-05", "awareness-01", "awareness-02", "awareness-03", "awareness-04", "awareness-05"];
for (const [i,id] of ids.entries()) {
  const target = topics.find(t=>t.id===id.split('-')[0]);
  const others = topics.filter(t=>t.id!==target.id);
  const options = [target,...[0,1,2].map(j=>others[(i+j)%others.length])];
  q(id,target.name,
    `Sample drill ${id}: Which topic in this lab has the following description in the objective list? ${target.description}`,
    ...options.map(t=>`${t.name}|The lab lists ${t.name} under objective ${t.objective}: ${t.description}`));
}
