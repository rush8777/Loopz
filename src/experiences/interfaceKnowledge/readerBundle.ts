import { reader } from "./reader";
declare global { interface Window { __movcuesInterfaceReader__?: typeof reader } }
window.__movcuesInterfaceReader__ = reader;
