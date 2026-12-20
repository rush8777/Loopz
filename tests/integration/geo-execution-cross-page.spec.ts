import { registerGeoExecutionScenario } from "./geo-execution-fixture";

// The integration runner starts fresh services per spec, preserving the normal
// task rate limit across independently tested browser workflows.
registerGeoExecutionScenario("cross-page");
