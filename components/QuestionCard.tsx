
import React from 'react';
import { GripVertical } from 'lucide-react';
import { Question } from '../types';

interface QuestionCardProps {
  question: Question;
  mode: 'BOOKLET' | 'CARDS';
  theme?: { [key: string]: string }; // Changed type to any for browser compatibility
  visualTemplate?: string | null; 
  onDragStart: (e: React.DragEvent, index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  index: number;
  isDragging: boolean;
  onImageClick: (imageUrl: string) => void; 
}

const QuestionCard: React.FC<QuestionCardProps> = ({ 
  question, 
  mode, 
  theme, 
  visualTemplate,
  onDragStart, 
  onDragOver, 
  onDragEnd,
  index,
  isDragging,
  onImageClick
}) => {
  const containerClasses = `question-card relative group transition-all duration-200 ${
    isDragging ? 'opacity-30 scale-95' : 'opacity-100'
  } ${mode === 'CARDS' ? 'h-full aspect-[4/3]' : ''}`;

  const dragHandle = (
    <div 
      className="absolute left-2 top-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 p-1 no-print z-30 transition-colors"
      onMouseDown={(e) => {
        const target = e.currentTarget.parentElement;
        if (target) target.setAttribute('draggable', 'true');
      }}
      onMouseUp={(e) => {
        const target = e.currentTarget.parentElement;
        if (target) target.setAttribute('draggable', 'false');
      }}
      data-html2canvas-ignore="true"
    >
      <GripVertical size={20} />
    </div>
  );

  if (mode === 'BOOKLET') {
    return (
      <div 
        className={`${containerClasses} py-6 border-b border-gray-200 last:border-0 pl-10 pr-4 bg-white/0`}
        onDragStart={(e) => onDragStart(e, index)}
        onDragOver={(e) => onDragOver(e, index)}
        onDragEnd={onDragEnd}
      >
        {dragHandle}
        <div className="flex gap-4 items-start">
          <div className="flex-1">
            <img 
              src={question.imageContent} 
              alt={`سؤال ${question.id}`} 
              className="max-w-full h-auto rounded shadow-sm border border-gray-100 pointer-events-none cursor-zoom-in"
              onClick={() => onImageClick(question.imageContent)}
            />
          </div>
        </div>
      </div>
    );
  }

  const cardStyle = {
    borderColor: theme?.borderColor || '#e2e8f0',
    backgroundColor: theme?.backgroundColor || '#ffffff',
    borderWidth: visualTemplate ? '0' : '2px',
    borderStyle: 'solid'
  };

  return (
    <div 
      className={`${containerClasses} rounded-2xl shadow-sm overflow-hidden flex flex-col items-center justify-center`}
      style={cardStyle}
      onDragStart={(e) => onDragStart(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDragEnd={onDragEnd}
    >
      {dragHandle}
      
      {visualTemplate && (
        <img 
          src={visualTemplate} 
          className="absolute inset-0 w-full h-full object-contain z-0" 
          alt="قالب خلفية"
        />
      )}

      <div className="relative z-10 w-full h-full pt-16 px-6 pb-6 flex flex-col items-center justify-start">
        <img 
          src={question.imageContent} 
          alt={`سؤال ${question.id}`} 
          className="max-w-full max-h-full object-contain pointer-events-none drop-shadow-sm cursor-zoom-in"
          onClick={() => onImageClick(question.imageContent)}
        />
      </div>
    </div>
  );
};

export default QuestionCard;