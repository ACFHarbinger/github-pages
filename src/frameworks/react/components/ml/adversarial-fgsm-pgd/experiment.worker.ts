import { exposeWorker } from '../shared/worker/exposeWorker';
import { runExperiment, type ExperimentInput } from '@/src/simulations/ml/adversarial-fgsm-pgd';

// Trains the local toy classifier(s) and measures robust accuracy off the main thread.
exposeWorker((input: ExperimentInput, ctx) => runExperiment(input, ctx));
