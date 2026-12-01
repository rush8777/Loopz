import { scanner } from "./scan";
declare global { interface Window { __movcuesInterfaceScanner__?: typeof scanner } }
window.__movcuesInterfaceScanner__ = scanner;
