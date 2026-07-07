/**
 * Core Type Definitions for Academic Alignment & APA Diagnostic App
 */

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime: string;
}

export interface AlignmentDetail {
  extracted: string;
  status: 'correct' | 'warning' | 'error';
  feedback: string;
}

export interface MethodologicalAlignment {
  problem: AlignmentDetail;
  questions: AlignmentDetail;
  objectives: AlignmentDetail;
  hypotheses: AlignmentDetail;
  methodology: AlignmentDetail;
  overallAlignmentScore: number;
  overallAlignmentFeedback: string;
}

export interface ApaSectionDetail {
  score: number;
  findings: string[];
  recommendations: string;
}

export interface ApaVerification {
  citations: ApaSectionDetail;
  references: ApaSectionDetail;
  structureAndFormat: ApaSectionDetail;
  overallApaScore: number;
  overallApaFeedback: string;
}

export interface AnalysisResult {
  title: string;
  author: string;
  methodologicalAlignment: MethodologicalAlignment;
  apaVerification: ApaVerification;
  generalDiagnostics: string;
  htmlReport: string;
}

export interface LoadingStep {
  id: number;
  label: string;
  status: 'idle' | 'loading' | 'success' | 'error';
}
