import { executeOperation } from "./geoAgent/executionAdapter";
declare global { interface Window { __movcuesExecuteOperation__?: typeof executeOperation } }
window.__movcuesExecuteOperation__ = executeOperation;
