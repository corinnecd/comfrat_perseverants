import {pendingSteps, type SuiviFile} from './suivi';

/** Pastille du menu : suivis à remplir, attributions à valider et demandes d'invitation. */
export const suiviTodo = (b: {files: SuiviFile[]; piliers: {requested: string | null}[]}) => pendingSteps(b.files).length + b.files.filter((f) => !f.validated).length + b.piliers.filter((p) => p.requested).length;
