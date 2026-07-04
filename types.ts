
export enum DisplayMode {
  BOOKLET = 'BOOKLET',
  CARDS = 'CARDS'
}

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export interface QuestionMetadata {
  stage?: string;
  grade?: string;
  subject?: string;
  subjectOther?: string;
  semester?: string;
  branch?: string;
  branchOther?: string;
  unit?: string;
  unitOther?: string;
  lesson?: string;
  difficulty?: DifficultyLevel;
  title?: string;
}

export interface Question {
  id: number;
  imageContent: string;
  metadata?: QuestionMetadata;
}

export interface ExtractionResult {
  questions: Array<{
    id: number;
    box_2d: [number, number, number, number];
    imageIndex: number;
  }>;
}

export interface ImageFile {
  id: string;
  file: File;
  preview: string;
  isTemplate: boolean;
}

export interface SavedProject {
  id: string;
  name: string;
  mode: DisplayMode;
  createdAt: number;
  metadata: QuestionMetadata; // التصنيف المرتبط بالمشروع
  data: {
    templates: (string | null)[];
    placements: { id: string; x: number; y: number; width: number; height: number; questionId?: number; }[][];
    annotations: { id: string; type: 'path' | 'text' | 'rect' | 'circle' | 'line'; points?: string; x?: number; y?: number; width?: number; height?: number; x2?: number; y2?: number; content?: string; color: string; strokeWidth: number; fontSize?: number; }[][];
  };
}
