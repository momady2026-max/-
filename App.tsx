import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Trash2, 
  Sparkles, 
  BookOpen, 
  CreditCard, 
  Loader2,
  Image as ImageIcon,
  Plus,
  PlusSquare,
  X,
  Replace,
  Wand2,
  ArrowRight,
  Monitor,
  Pencil,
  Eraser,
  ChevronDown,
  Layers,
  GraduationCap,
  FileText,
  Download,
  Printer,
  Clock,
  Database,
  Check,
  CloudUpload,
  CalendarDays,
  Library,
  Save,
  Palette,
  Square,
  Circle as CircleIcon,
  Minus,
  MousePointer2,
  Undo2,
  Redo2,
  Minimize,
  Maximize,
  Type,
  PencilRuler,
  Settings2,
  Search,
  RotateCcw,
  CheckCheck
} from 'lucide-react';
import { Question, DisplayMode, QuestionMetadata, SavedProject } from './types';
import { detectTemplateSlots, extractQuestionCoordinates } from './services/geminiService';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import ZoomModal from './components/ZoomModal';

interface Annotation {
  id: string;
  type: 'path' | 'text' | 'rect' | 'circle' | 'line';
  points?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  x2?: number;
  y2?: number;
  content?: string;
  color: string;
  strokeWidth: number;
  fontSize?: number;
}

interface QuestionPlacement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  questionId?: number; 
  objectFit?: 'fill' | 'contain';
}

interface ModeData {
  templates: (string | null)[];
  placements: QuestionPlacement[][];
  annotations: Annotation[][];
  activePageIndex: number;
}

const STAGE_OPTIONS = ['الابتدائية', 'الإعدادية', 'الثانوية'];
const GRADE_OPTIONS: Record<string, string[]> = {
  'الابتدائية': ['الصف الأول', 'الصف الثاني', 'الصف الثالث', 'الصف الرابع', 'الصف الخامس', 'الصف السادس'],
  'الإعدادية': ['الصف الأول', 'الصف الثاني', 'الصف الثالث'],
  'الثانوية': ['الصف الأول', 'الصف الثاني', 'الصف الثالث']
};

const SUBJECT_OPTIONS = ['لغة عربية', 'رياضيات', 'لغة انجليزية', 'علوم', 'دراسات', 'أخرى'];
const SEMESTER_OPTIONS = ['الترم الأول', 'الترم الثاني'];

const DRAW_COLORS = [
  { name: 'أسود', value: '#000000' },
  { name: 'أبيض', value: '#ffffff' },
  { name: 'أحمر', value: '#ef4444' },
  { name: 'أزرق', value: '#3b82f6' },
  { name: 'أخضر', value: '#22c55e' },
  { name: 'برتقالي', value: '#f97316' },
  { name: 'بنفسجي', value: '#a855f7' },
  { name: 'أصفر', value: '#eab308' }
];

interface MetadataFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  isSelect?: boolean;
  options?: string[];
  icon?: React.ElementType;
  placeholder?: string;
  className?: string;
}

const MetadataField: React.FC<MetadataFieldProps> = ({ label, value, onChange, isSelect = false, options = [], icon: Icon, placeholder, className = "" }) => (
  <div className={`flex flex-col gap-1.5 flex-1 min-w-[140px] ${className}`}>
    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 whitespace-nowrap">
      {Icon && <Icon size={12} className="shrink-0" />}
      {label}
    </label>
    <div className="relative group">
      {isSelect ? (
        <select 
          value={value || ''} 
          onChange={e => onChange(e.target.value)}
          className="w-full bg-slate-100 border-2 border-transparent focus:border-blue-500 focus:bg-white rounded-xl px-3 py-2.5 text-[11px] font-bold text-slate-700 outline-none appearance-none transition-all cursor-pointer"
        >
          <option value="">{placeholder || "الكل"}</option>
          {options.map((opt: string) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      ) : (
        <input 
          type="text" 
          value={value || ''} 
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder || label}
          className="w-full bg-slate-100 border-2 border-transparent focus:border-blue-500 focus:bg-white rounded-xl px-3 py-2.5 text-[11px] font-bold text-slate-700 outline-none transition-all placeholder:text-slate-300"
        />
      )}
      {isSelect && <ChevronDown size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-blue-500" />}
    </div>
  </div>
);

const normalizePlacementsPage = (pagePlacements: QuestionPlacement[], projectMode: DisplayMode): QuestionPlacement[] => {
  if (!pagePlacements || pagePlacements.length === 0) return [];
  const isOldFormat = pagePlacements.some(p => p.width > 100 || p.height > 100 || p.x > 100 || p.y > 100);
  if (!isOldFormat) return pagePlacements;

  const isBooklet = projectMode === DisplayMode.BOOKLET;
  const refW = isBooklet ? 794 : 559;
  const refH = isBooklet ? 1123 : 397;

  return pagePlacements.map(p => ({
    ...p,
    x: Math.max(0, Math.min(100, (p.x / refW) * 100)),
    y: Math.max(0, Math.min(100, (p.y / refH) * 100)),
    width: Math.max(2, Math.min(100, (p.width / refW) * 100)),
    height: Math.max(2, Math.min(100, (p.height / refH) * 100))
  }));
};

const App: React.FC = () => {
  const [appStage, setAppStage] = useState<'LANDING' | 'EDITING' | 'LIBRARY' | 'BANK'>('LANDING');
  const [mode, setMode] = useState<DisplayMode>(DisplayMode.BOOKLET);
  const [globalQuestions, setGlobalQuestions] = useState<Question[]>([]);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const [bookletData, setBookletData] = useState<ModeData>({
    templates: [null], placements: [[]], annotations: [[]], activePageIndex: 0
  });

  const [cardsData, setCardsData] = useState<ModeData>({
    templates: [null], placements: [[]], annotations: [[]], activePageIndex: 0
  });

  const currentData = mode === DisplayMode.BOOKLET ? bookletData : cardsData;
  const setCurrentData = mode === DisplayMode.BOOKLET ? setBookletData : setCardsData;

  const [isProcessingQuestions, setIsProcessingQuestions] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null);
  const [showUploadWizard, setShowUploadWizard] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [selectedQuestionMenu, setSelectedQuestionMenu] = useState<number | null>(null);
  
  const [uploadMetadata, setUploadMetadata] = useState<QuestionMetadata>({ difficulty: 'MEDIUM' });
  const [filterMetadata, setFilterMetadata] = useState<QuestionMetadata & { search?: string }>({});
  const [libraryFilter, setLibraryFilter] = useState<QuestionMetadata>({});
  
  const [tool, setTool] = useState<'SELECT' | 'PEN' | 'TEXT' | 'ERASER' | 'RECT' | 'CIRCLE' | 'LINE'>('SELECT');
  const [drawColor, setDrawColor] = useState('#000000');
  const [brushWidth, setBrushWidth] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [isAdvancedEditMode, setIsAdvancedEditMode] = useState(false);

  // Drawing temp states
  const [startPoint, setStartPoint] = useState<{x: number, y: number} | null>(null);
  const [tempShape, setTempShape] = useState<Annotation | null>(null);

  const [notification, setNotification] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  const [replacingSlotId, setReplacingSlotId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null); 
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [showAiAddPageModal, setShowAiAddPageModal] = useState(false);
  const [aiSelectedImages, setAiSelectedImages] = useState<string[]>([]);
  const [aiUploadMetadata, setAiUploadMetadata] = useState<QuestionMetadata>({ difficulty: 'MEDIUM' });
  const aiFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const storedProjects = localStorage.getItem('educational_projects');
    const storedQuestions = localStorage.getItem('educational_questions');
    if (storedProjects) setSavedProjects(JSON.parse(storedProjects));
    if (storedQuestions) setGlobalQuestions(JSON.parse(storedQuestions));
  }, []);

  useEffect(() => {
    localStorage.setItem('educational_questions', JSON.stringify(globalQuestions));
  }, [globalQuestions]);

  const handleSetAppStage = (stage: 'LANDING' | 'EDITING' | 'LIBRARY' | 'BANK') => {
    if (stage === 'LIBRARY') setLibraryFilter({}); 
    if (stage === 'BANK') setFilterMetadata({});
    setAppStage(stage);
  };

  const canvasSize = useMemo(() => mode === DisplayMode.BOOKLET ? { width: '210mm', height: '297mm' } : { width: '148mm', height: '105mm' }, [mode]);

  const usedQuestionIds = useMemo(() => {
    const ids = new Set<number>();
    currentData.placements.forEach(page => page.forEach(slot => { if (slot.questionId) ids.add(slot.questionId); }));
    return ids;
  }, [currentData]);

  const filteredQuestions = useMemo(() => {
    return globalQuestions.filter(q => {
      const m = q.metadata || {};
      const f = filterMetadata;
      if (f.stage && m.stage !== f.stage) return false;
      if (f.grade && m.grade !== f.grade) return false;
      if (f.subject && m.subject !== f.subject) return false;
      if (f.semester && m.semester !== f.semester) return false;
      if (f.search && !m.title?.toLowerCase().includes(f.search.toLowerCase()) && !m.stage?.toLowerCase().includes(f.search.toLowerCase()) && !m.subject?.toLowerCase().includes(f.search.toLowerCase())) return false;
      return true;
    });
  }, [globalQuestions, filterMetadata]);

  const filteredLibrary = useMemo(() => {
    return savedProjects.filter(p => {
      const m = p.metadata || {};
      const f = libraryFilter;
      if (f.stage && m.stage !== f.stage) return false;
      if (f.grade && m.grade !== f.grade) return false;
      if (f.subject && m.subject !== f.subject) return false;
      return true;
    });
  }, [savedProjects, libraryFilter]);

  const fileToBase64 = (file: File): Promise<string> => new Promise((r, j) => {
    const reader = new FileReader(); reader.readAsDataURL(file);
    reader.onload = () => r(reader.result as string); reader.onerror = e => j(e);
  });

  const cropImage = (imageBase64: string, box_2d: [number, number, number, number]): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = imageBase64;
      img.onload = () => {
        const [ymin, xmin, ymax, xmax] = box_2d;
        // Convert normalized [0, 1000] coordinates to pixels
        const x = (xmin / 1000) * img.naturalWidth;
        const y = (ymin / 1000) * img.naturalHeight;
        const width = ((xmax - xmin) / 1000) * img.naturalWidth;
        const height = ((ymax - ymin) / 1000) * img.naturalHeight;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Fill a white background to prevent any dark/black background artifacts
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png'));
        } else {
          reject(new Error("Could not get canvas context"));
        }
      };
      img.onerror = (e) => reject(e);
    });
  };

  const handleAiAddPageClick = () => {
    setAiSelectedImages([]);
    setAiUploadMetadata({ ...uploadMetadata });
    setShowAiAddPageModal(true);
  };

  const handleAiUploadSelect = async (files: FileList) => {
    const list = Array.from(files);
    const imagesArray: string[] = [];
    for (const f of list) {
      const b64 = await fileToBase64(f);
      imagesArray.push(b64);
    }
    setAiSelectedImages(prev => [...prev, ...imagesArray]);
  };

  const processAiExtraction = async () => {
    if (aiSelectedImages.length === 0) return;
    setIsProcessingQuestions(true);
    setUploadProgress(10);
    setProcessingStatus("جاري الاستعانة بـ AI لتحديد الأسئلة...");
    try {
      const result = await extractQuestionCoordinates(aiSelectedImages, null);
      
      if (!result || !result.questions || result.questions.length === 0) {
        throw new Error("لم يتم تحديد أي أسئلة في الصفحة.");
      }

      setUploadProgress(50);
      setProcessingStatus("تم العثور على الأسئلة! جاري استخراج وقص الصور بالترتيب...");

      // Sort questions: sequential placement order (first by image index, then by ymin (top-to-bottom))
      const sorted = [...result.questions].sort((a, b) => {
        if (a.imageIndex !== b.imageIndex) {
          return a.imageIndex - b.imageIndex;
        }
        return a.box_2d[0] - b.box_2d[0];
      });

      const newQuestions: Question[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const item = sorted[i];
        const originalImage = aiSelectedImages[item.imageIndex];
        try {
          const croppedBase64 = await cropImage(originalImage, item.box_2d);
          newQuestions.push({
            id: Date.now() + Math.floor(Math.random() * 100000) + i,
            imageContent: croppedBase64,
            metadata: { 
              ...aiUploadMetadata,
              title: `سؤال مستخرج ${i + 1}`
            }
          });
        } catch (cropErr) {
          console.error("Failed to crop question", item.id, cropErr);
        }
        setUploadProgress(50 + Math.floor(((i + 1) / sorted.length) * 40));
      }

      if (newQuestions.length === 0) {
        throw new Error("فشل قص الأسئلة من الصورة.");
      }

      setGlobalQuestions(prev => [...prev, ...newQuestions]);
      setUploadProgress(100);
      setProcessingStatus(`تم اكتشاف وقص عدد ${newQuestions.length} أسئلة وحفظها بالترتيب بنجاح!`);
      setTimeout(() => {
        setIsProcessingQuestions(false);
        setShowAiAddPageModal(false);
        setNotification({ message: `تمت إضافة ${newQuestions.length} أسئلة لبنك الأسئلة بالترتيب!`, type: 'success' });
        setTimeout(() => setNotification(null), 3000);
      }, 1500);

    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "حدث خطأ أثناء معالجة الصفحة بالذكاء الاصطناعي.";
      console.error(err);
      alert(errorMsg);
      setIsProcessingQuestions(false);
    }
  };

  const handleGlobalQuestionUpload = async (fileList: FileList) => {
    if (!fileList.length) return;
    setIsProcessingQuestions(true); 
    setShowUploadWizard(false);
    setUploadProgress(10);
    setProcessingStatus("جاري تحضير الصور للرفع...");
    try {
      const files = Array.from(fileList) as File[];
      const newQuestions: Question[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const base64 = await fileToBase64(file);
        newQuestions.push({ id: Math.floor(Math.random() * 1000000), imageContent: base64, metadata: { ...uploadMetadata } });
        setUploadProgress(10 + Math.floor(((i + 1) / files.length) * 90));
      }
      setGlobalQuestions(prev => [...prev, ...newQuestions]);
      setProcessingStatus("تمت إضافة الصور للبنك بنجاح!");
      setTimeout(() => { setIsProcessingQuestions(false); setUploadProgress(0); }, 800);
    } catch (err) { 
      alert("حدث خطأ أثناء الرفع.");
      setIsProcessingQuestions(false);
    }
  };

  const addQuestionToTest = (questionId: number) => {
    const pageIndex = currentData.activePageIndex;
    const placements = [...currentData.placements];

    if (replacingSlotId) {
      const slotIdx = placements[pageIndex].findIndex(s => s.id === replacingSlotId);
      if (slotIdx !== -1) {
        placements[pageIndex][slotIdx].questionId = questionId;
        setCurrentData(prev => ({ ...prev, placements }));
        setReplacingSlotId(null);
        handleSetAppStage('EDITING');
        return;
      }
    }

    const emptySlotIndex = placements[pageIndex].findIndex(s => !s.questionId);
    if (emptySlotIndex !== -1) {
      placements[pageIndex][emptySlotIndex].questionId = questionId;
      setCurrentData(prev => ({ ...prev, placements }));
    } else {
      const container = pageRefs.current[pageIndex];
      const newId = Math.random().toString(36).substr(2, 9);
      let w = 92, h = 15, x = 4, y = 10;
      if (container) {
        const cW = container.offsetWidth;
        const cH = container.offsetHeight;
        const mmToPx = cW / (mode === DisplayMode.BOOKLET ? 210 : 148);
        w = 92;
        h = ((45 * mmToPx) / cH) * 100;
        x = 4;
        const lastSlot = placements[pageIndex][placements[pageIndex].length - 1];
        if (lastSlot) y = Math.min(100 - h - 2, lastSlot.y + lastSlot.height + 3);
      }
      placements[pageIndex].push({ id: newId, x, y, width: w, height: h, questionId });
      setCurrentData(prev => ({ ...prev, placements }));
    }
    handleSetAppStage('EDITING'); 
  };

  const selectAllQuestions = () => {
    if (filteredQuestions.length === 0) return;
    const pageIndex = currentData.activePageIndex;
    const placements = [...currentData.placements];
    const container = pageRefs.current[pageIndex];
    if (!container) return;
    
    const cW = container.offsetWidth;
    const cH = container.offsetHeight;
    const mmToPx = cW / (mode === DisplayMode.BOOKLET ? 210 : 148);
    const slotW = 92;
    const slotH = ((45 * mmToPx) / cH) * 100;
    const slotX = 4;

    const currentPlacements = placements[pageIndex];
    
    filteredQuestions.forEach(q => {
      // Find empty slot first
      const emptyIdx = currentPlacements.findIndex(s => !s.questionId);
      if (emptyIdx !== -1) {
        currentPlacements[emptyIdx].questionId = q.id;
      } else {
        const lastSlot = currentPlacements[currentPlacements.length - 1];
        const nextY = lastSlot ? lastSlot.y + lastSlot.height + 3 : 10;
        currentPlacements.push({
          id: Math.random().toString(36).substr(2, 9),
          x: slotX,
          y: Math.min(100 - slotH - 2, nextY),
          width: slotW,
          height: slotH,
          questionId: q.id
        });
      }
    });

    setCurrentData(prev => ({ ...prev, placements }));
    setNotification({ message: `تمت إضافة ${filteredQuestions.length} سؤال للقالب`, type: 'success' });
    setTimeout(() => setNotification(null), 3000);
    handleSetAppStage('EDITING');
  };

  const saveCurrentProject = () => {
    const existingProject = activeProjectId ? savedProjects.find(p => p.id === activeProjectId) : null;
    const projectName = prompt("أدخل اسماً للمشروع:", existingProject?.name || "مشروع جديد");
    if (!projectName) return;
    const project: SavedProject = {
      id: activeProjectId || Math.random().toString(36).substr(2, 9),
      name: projectName,
      mode: mode,
      createdAt: existingProject?.createdAt || Date.now(),
      metadata: { ...uploadMetadata }, 
      data: { templates: currentData.templates, placements: currentData.placements, annotations: currentData.annotations }
    };
    const updatedProjects = activeProjectId ? savedProjects.map(p => p.id === activeProjectId ? project : p) : [...savedProjects, project];
    setSavedProjects(updatedProjects);
    localStorage.setItem('educational_projects', JSON.stringify(updatedProjects));
    setActiveProjectId(project.id);
    setNotification({ message: `تم حفظ الاختبار بنجاح: ${projectName}`, type: 'success' });
    setTimeout(() => setNotification(null), 3000);
    if (confirm(`تم الحفظ بنجاح.\nهل تريد الذهاب إلى المكتبة الآن؟`)) handleSetAppStage('LIBRARY');
  };

  const loadProject = (project: SavedProject) => {
    setMode(project.mode);
    setUploadMetadata(project.metadata || { difficulty: 'MEDIUM' }); 
    const targetSetData = project.mode === DisplayMode.BOOKLET ? setBookletData : setCardsData;
    const normalizedPlacements = project.data.placements.map(page => normalizePlacementsPage(page, project.mode));
    targetSetData({ templates: project.data.templates, placements: normalizedPlacements, annotations: project.data.annotations, activePageIndex: 0 });
    setActiveProjectId(project.id);
    handleSetAppStage('EDITING');
  };

  const deleteProject = (id: string) => {
    if (!confirm("هل أنت متأكد من حذف المشروع؟")) return;
    const updated = savedProjects.filter(p => p.id !== id);
    setSavedProjects(updated);
    localStorage.setItem('educational_projects', JSON.stringify(updated));
    if (activeProjectId === id) setActiveProjectId(null);
  };

  const deleteFromBank = (e: React.MouseEvent, questionId: number) => {
    e.stopPropagation();
    if (!confirm("حذف الصورة من البنك؟")) return;
    setGlobalQuestions(prev => prev.filter(q => q.id !== questionId));
  };

  const deletePlacement = (id: string) => {
    setCurrentData(prev => ({ ...prev, placements: prev.placements.map((p, i) => i === prev.activePageIndex ? p.filter(item => item.id !== id) : p) }));
    setSelectedPlacementId(null);
  };

  const autoDetectSlotsOnActivePage = async () => {
    const currentTemplate = currentData.templates[currentData.activePageIndex];
    if (!currentTemplate) return; setIsLoading(true);
    try {
      const result = await detectTemplateSlots(currentTemplate);
      const container = pageRefs.current[currentData.activePageIndex];
      if (!container) return;
      const newPlacements = result.slots.map((slot: { box_2d: number[] }) => {
        const [ymin, xmin, ymax, xmax] = slot.box_2d;
        return { 
          id: Math.random().toString(36).substr(2, 9), 
          x: (xmin / 1000) * 100, 
          y: (ymin / 1000) * 100, 
          width: ((xmax - xmin) / 1000) * 100, 
          height: ((ymax - ymin) / 1000) * 100 
        };
      });
      setCurrentData(prev => ({ ...prev, placements: prev.placements.map((p, i) => i === prev.activePageIndex ? [...p, ...newPlacements] : p) }));
    } finally { setIsLoading(false); }
  };

  const addManualSlot = () => {
    const container = pageRefs.current[currentData.activePageIndex];
    const newId = Math.random().toString(36).substr(2, 9);
    let w = 92; let h = 15; let x = 4; let y = 10;
    if (container) {
      const cW = container.offsetWidth;
      const cH = container.offsetHeight;
      const mmToPx = cW / (mode === DisplayMode.BOOKLET ? 210 : 148);
      w = 92;
      h = ((30 * mmToPx) / cH) * 100;
      x = 4;
      const currentPlacements = currentData.placements[currentData.activePageIndex];
      const lastSlot = currentPlacements[currentPlacements.length - 1];
      if (lastSlot) {
        y = Math.min(100 - h - 2, lastSlot.y + lastSlot.height + 3);
      }
    }
    setCurrentData(prev => ({ ...prev, placements: prev.placements.map((p, i) => i === prev.activePageIndex ? [...p, { id: newId, x, y, width: w, height: h }] : p) }));
    setSelectedPlacementId(newId);
  };

  const getMousePos = (e: React.MouseEvent | MouseEvent) => {
    const container = pageRefs.current[currentData.activePageIndex]; if (!container) return { x: 0, y: 0 };
    const rect = container.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (tool === 'TEXT') {
      const { x, y } = getMousePos(e);
      const content = prompt("أدخل النص:");
      if (content?.trim()) {
        const newAnnotation: Annotation = { 
          id: Math.random().toString(36).substr(2, 9), 
          type: 'text', 
          x, 
          y, 
          content: content.trim(), 
          color: drawColor, 
          strokeWidth: brushWidth,
          fontSize: mode === DisplayMode.BOOKLET ? 20 : 16 
        };
        setCurrentData(prev => ({ ...prev, annotations: prev.annotations.map((a, i) => i === prev.activePageIndex ? [...a, newAnnotation] : a) }));
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isAdvancedEditMode) return;
    const { x, y } = getMousePos(e);
    setStartPoint({x, y});
    setIsDrawing(true);
    if (tool === 'PEN') setCurrentPath(`M ${x} ${y}`);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !startPoint) return;
    const { x, y } = getMousePos(e);
    
    if (tool === 'PEN') {
      setCurrentPath(prev => `${prev} L ${x} ${y}`);
    } else if (tool === 'RECT') {
      setTempShape({
        id: 'temp', type: 'rect', x: Math.min(startPoint.x, x), y: Math.min(startPoint.y, y),
        width: Math.abs(x - startPoint.x), height: Math.abs(y - startPoint.y), color: drawColor, strokeWidth: brushWidth
      });
    } else if (tool === 'CIRCLE') {
      const radius = Math.sqrt(Math.pow(x - startPoint.x, 2) + Math.pow(y - startPoint.y, 2));
      setTempShape({
        id: 'temp', type: 'circle', x: startPoint.x, y: startPoint.y, width: radius, color: drawColor, strokeWidth: brushWidth
      });
    } else if (tool === 'LINE') {
      setTempShape({
        id: 'temp', type: 'line', x: startPoint.x, y: startPoint.y, x2: x, y2: y, color: drawColor, strokeWidth: brushWidth
      });
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing) return;
    const pageIndex = currentData.activePageIndex;
    
    if (tool === 'PEN' && currentPath) {
      const newAnn: Annotation = { id: Math.random().toString(36).substr(2, 9), type: 'path', points: currentPath, color: drawColor, strokeWidth: brushWidth };
      setCurrentData(prev => ({ ...prev, annotations: prev.annotations.map((a, i) => i === pageIndex ? [...a, newAnn] : a) }));
    } else if (tempShape) {
      setCurrentData(prev => ({ ...prev, annotations: prev.annotations.map((a, i) => i === pageIndex ? [...a, {...tempShape, id: Math.random().toString(36).substr(2, 9)}] : a) }));
    }
    
    setIsDrawing(false); setCurrentPath(''); setTempShape(null); setStartPoint(null);
  };

  const addNewPage = () => {
    setCurrentData(prev => ({ ...prev, templates: [...prev.templates, null], placements: [...prev.placements, []], annotations: [...prev.annotations, []], activePageIndex: prev.templates.length }));
  };

  const deletePage = (index: number) => {
    if (currentData.templates.length <= 1) return;
    setCurrentData(prev => ({ ...prev, templates: prev.templates.filter((_, i) => i !== index), placements: prev.placements.filter((_, i) => i !== index), annotations: prev.annotations.filter((_, i) => i !== index), activePageIndex: prev.activePageIndex === index ? Math.max(0, prev.activePageIndex - 1) : (prev.activePageIndex > index ? prev.activePageIndex - 1 : prev.activePageIndex) }));
  };

  const exportToPDF = async () => {
    setIsExporting(true); setExportProgress(0);
    const pdf = new jsPDF(mode === DisplayMode.BOOKLET ? 'p' : 'l', 'mm', mode === DisplayMode.BOOKLET ? 'a4' : [148, 105]); const originalPage = currentData.activePageIndex;
    try {
      for (let i = 0; i < currentData.templates.length; i++) {
        setExportProgress(Math.round(((i + 1) / currentData.templates.length) * 100));
        setCurrentData(prev => ({ ...prev, activePageIndex: i })); await new Promise(r => setTimeout(r, 600));
        const container = pageRefs.current[i];
        if (container) {
          const canvas = await html2canvas(container, { scale: 3, useCORS: true, backgroundColor: '#ffffff' }); const imgData = canvas.toDataURL('image/jpeg', 0.95);
          if (i > 0) pdf.addPage(); if (mode === DisplayMode.BOOKLET) pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297); else pdf.addImage(imgData, 'JPEG', 0, 0, 148, 105);
        }
      }
      pdf.save(`Layout_${Date.now()}.pdf`);
    } finally { setCurrentData(prev => ({ ...prev, activePageIndex: originalPage })); setIsExporting(false); }
  };

  const handleResizeStart = (e: React.MouseEvent, slotId: string, handle: string) => {
    e.stopPropagation(); e.preventDefault();
    const pageIndex = currentData.activePageIndex;
    const slotIdx = currentData.placements[pageIndex].findIndex(s => s.id === slotId);
    if (slotIdx === -1) return;
    const initialSlot = { ...currentData.placements[pageIndex][slotIdx] };
    const startX = e.clientX; const startY = e.clientY;

    const onMove = (me: MouseEvent) => {
      const container = pageRefs.current[pageIndex];
      if (!container) return;
      const cW = container.offsetWidth;
      const cH = container.offsetHeight;
      const dxPercent = ((me.clientX - startX) / cW) * 100;
      const dyPercent = ((me.clientY - startY) / cH) * 100;
      
      const next = [...currentData.placements];
      const s = { ...initialSlot };
      
      if (handle.includes('e')) s.width = Math.max(2, Math.min(100 - initialSlot.x, initialSlot.width + dxPercent));
      if (handle.includes('w')) { 
        const maxDX = initialSlot.width - 2;
        const boundedDX = Math.max(-initialSlot.x, Math.min(maxDX, dxPercent));
        s.width = initialSlot.width - boundedDX; 
        s.x = initialSlot.x + boundedDX; 
      }
      if (handle.includes('s')) s.height = Math.max(2, Math.min(100 - initialSlot.y, initialSlot.height + dyPercent));
      if (handle.includes('n')) { 
        const maxDY = initialSlot.height - 2;
        const boundedDY = Math.max(-initialSlot.y, Math.min(maxDY, dyPercent));
        s.height = initialSlot.height - boundedDY; 
        s.y = initialSlot.y + boundedDY; 
      }
      
      next[pageIndex][slotIdx] = s;
      setCurrentData(prev => ({ ...prev, placements: next }));
    };

    const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };

  const renderAnnotations = (anns: Annotation[]) => {
    return anns?.map(ann => {
      if (ann.type === 'path') return <path key={ann.id} d={ann.points} fill="none" stroke={ann.color} strokeWidth={ann.strokeWidth} strokeLinecap="round" />;
      if (ann.type === 'rect') return <rect key={ann.id} x={ann.x} y={ann.y} width={ann.width} height={ann.height} fill="none" stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      if (ann.type === 'circle') return <circle key={ann.id} cx={ann.x} cy={ann.y} r={ann.width} fill="none" stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      if (ann.type === 'line') return <line key={ann.id} x1={ann.x} y1={ann.y} x2={ann.x2} y2={ann.y2} stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      if (ann.type === 'text') return <text key={ann.id} x={ann.x} y={ann.y} fill={ann.color} style={{ fontSize: ann.fontSize, fontWeight: 'bold', fontFamily: 'Cairo', pointerEvents: tool === 'ERASER' ? 'auto' : 'none', cursor: 'pointer' }} onClick={() => { if(tool === 'ERASER') setCurrentData(prev => ({ ...prev, annotations: prev.annotations.map((a, i) => i === prev.activePageIndex ? a.filter(item => item.id !== ann.id) : a) })); }}>{ann.content}</text>;
      return null;
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col select-none overflow-hidden" onClick={() => setSelectedPlacementId(null)}>
      
      {appStage === 'LANDING' && (
        <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
          <div className="max-w-4xl w-full">
            <div className="text-center mb-12">
              <div className="inline-flex p-4 bg-blue-600 rounded-[2rem] text-white shadow-2xl mb-8"><Sparkles size={48} /></div>
              <h1 className="text-5xl font-black text-slate-900 mb-4 tracking-tight">منظم الأسئلة الذكي</h1>
              <p className="text-slate-500 font-bold text-lg">ارفع صور الأسئلة ونظمها بسهولة واحترافية</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              <button onClick={() => { setMode(DisplayMode.BOOKLET); handleSetAppStage('EDITING'); setActiveProjectId(null); }} className="group bg-white p-8 rounded-[3rem] shadow-xl border-4 border-transparent hover:border-blue-500 transition-all flex flex-col items-center text-center">
                <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-[1.5rem] flex items-center justify-center mb-6"><BookOpen size={40} /></div>
                <h2 className="text-xl font-black text-slate-800 mb-2">قالب البوكليت</h2>
                <p className="text-slate-400 font-bold text-xs">اختبارات (A4)</p>
              </button>
              <button onClick={() => { setMode(DisplayMode.CARDS); handleSetAppStage('EDITING'); setActiveProjectId(null); }} className="group bg-white p-8 rounded-[3rem] shadow-xl border-4 border-transparent hover:border-indigo-500 transition-all flex flex-col items-center text-center">
                <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-[1.5rem] flex items-center justify-center mb-6"><CreditCard size={40} /></div>
                <h2 className="text-xl font-black text-slate-800 mb-2">قالب الكروت</h2>
                <p className="text-slate-400 font-bold text-xs">بطاقات مراجعة</p>
              </button>
              <button onClick={() => handleSetAppStage('BANK')} className="group bg-white p-8 rounded-[3rem] shadow-xl border-4 border-transparent hover:border-green-500 transition-all flex flex-col items-center text-center">
                <div className="w-20 h-20 bg-green-50 text-green-600 rounded-[1.5rem] flex items-center justify-center mb-6"><Database size={40} /></div>
                <h2 className="text-xl font-black text-slate-800 mb-2">بنك الصور</h2>
                <p className="text-slate-400 font-bold text-xs">إدارة محتواك</p>
              </button>
              <button onClick={() => handleSetAppStage('LIBRARY')} className="group bg-white p-8 rounded-[3rem] shadow-xl border-4 border-transparent hover:border-amber-500 transition-all flex flex-col items-center text-center">
                <div className="w-20 h-20 bg-amber-50 text-amber-600 rounded-[1.5rem] flex items-center justify-center mb-6"><Library size={40} /></div>
                <h2 className="text-xl font-black text-slate-800 mb-2">المكتبة</h2>
                <p className="text-slate-400 font-bold text-xs">أعمالك المحفوظة</p>
              </button>
            </div>
          </div>
        </div>
      )}

      {appStage === 'LIBRARY' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          <header className="h-20 bg-white border-b px-8 flex items-center justify-between shadow-sm z-[100]">
            <div className="flex items-center gap-4">
              <button onClick={() => handleSetAppStage('LANDING')} className="p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"><ArrowRight size={24} /></button>
              <h2 className="text-2xl font-black text-slate-900">المكتبة الذكية</h2>
            </div>
          </header>
          <div className="bg-white border-b px-8 py-4 flex flex-wrap gap-4 items-end shadow-sm">
            <MetadataField isSelect options={STAGE_OPTIONS} value={libraryFilter.stage} onChange={(v: string) => setLibraryFilter(p => ({...p, stage: v, grade: ''}))} placeholder="كل المراحل" icon={GraduationCap} />
            <MetadataField isSelect options={libraryFilter.stage ? GRADE_OPTIONS[libraryFilter.stage] : []} value={libraryFilter.grade} onChange={(v: string) => setLibraryFilter(p => ({...p, grade: v}))} placeholder="كل الصفوف" icon={Layers} />
            <button onClick={() => setLibraryFilter({})} className="px-6 py-3 text-xs font-black text-red-500 hover:bg-red-50 rounded-xl transition-colors">إعادة ضبط</button>
          </div>
          <main className="flex-1 p-12 overflow-y-auto custom-scrollbar">
            <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredLibrary.map(project => (
                <div key={project.id} className="group bg-white rounded-[2.5rem] border-2 border-slate-100 hover:border-blue-500 transition-all p-8 flex flex-col shadow-sm hover:shadow-xl relative overflow-hidden">
                  <h3 className="text-xl font-black text-slate-800 mb-4">{project.name}</h3>
                  <div className="flex flex-wrap gap-2 mb-6">
                    {project.metadata?.stage && <div className="px-3 py-1 bg-slate-100 text-[9px] font-black rounded-lg">{project.metadata.stage}</div>}
                    {project.metadata?.subject && <div className="px-3 py-1 bg-blue-50 text-[9px] font-black text-blue-600 rounded-lg">{project.metadata.subject}</div>}
                  </div>
                  <div className="mt-auto pt-6 border-t flex items-center justify-between">
                    <span className="text-slate-400 text-xs font-bold"><Clock size={12} className="inline mr-1" /> {new Date(project.createdAt).toLocaleDateString('ar-EG')}</span>
                    <div className="flex gap-2">
                      <button onClick={() => deleteProject(project.id)} className="p-3 text-red-400 hover:bg-red-50 rounded-xl transition-all"><Trash2 size={16} /></button>
                      <button onClick={() => loadProject(project)} className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl font-black text-xs hover:bg-blue-600 hover:text-white transition-all">فتح</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </main>
        </div>
      )}

      {appStage === 'BANK' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          <header className="h-20 bg-white border-b px-8 flex items-center justify-between shadow-sm z-[100]">
            <div className="flex items-center gap-4">
              <button onClick={() => handleSetAppStage(replacingSlotId ? 'EDITING' : (activeProjectId ? 'EDITING' : 'LANDING'))} className="p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"><ArrowRight size={24} /></button>
              <h2 className="text-2xl font-black text-slate-900">بنك الصور المرفوعة</h2>
            </div>
             <div className="flex items-center gap-3">
              <button onClick={handleAiAddPageClick} className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white rounded-2xl font-black text-sm hover:bg-purple-700 transition-all shadow-lg group">
                <Sparkles size={20} className="group-hover:animate-pulse" /> AI ADD PAGE
              </button>
              <button onClick={selectAllQuestions} className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-2xl font-black text-sm hover:bg-blue-700 transition-all shadow-lg">
                <CheckCheck size={20} /> تحديد كل المفلتر
              </button>
              <button onClick={() => setShowUploadWizard(true)} className="flex items-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-2xl font-black text-sm hover:bg-black transition-all shadow-lg">
                <PlusSquare size={20} /> رفع صور جديدة
              </button>
            </div>
          </header>

          {/* فلترة البنك بتصميم عصري يحاكي الصورة */}
          <div className="bg-white border-b px-8 py-6 flex flex-wrap gap-x-8 gap-y-6 items-end shadow-sm animate-in slide-in-from-top duration-300">
            {/* خانة البحث */}
            <div className="flex flex-col gap-1.5 flex-1 min-w-[200px]">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 whitespace-nowrap">
                <Search size={12} className="shrink-0" /> ابحث في الصور
              </label>
              <div className="relative group">
                <input 
                  type="text" 
                  value={filterMetadata.search || ''} 
                  onChange={e => setFilterMetadata(p => ({...p, search: e.target.value}))}
                  placeholder="كلمات دلالية..."
                  className="w-full bg-slate-50 border-2 border-transparent focus:border-blue-500 focus:bg-white rounded-xl px-3 py-2.5 text-[11px] font-bold text-slate-700 outline-none transition-all placeholder:text-slate-300"
                />
              </div>
            </div>

            <MetadataField 
              label="المرحلة" 
              isSelect 
              options={STAGE_OPTIONS} 
              value={filterMetadata.stage} 
              onChange={(v: string) => setFilterMetadata(p => ({...p, stage: v, grade: ''}))} 
              placeholder="اختر المرحلة" 
              icon={GraduationCap} 
            />
            <MetadataField 
              label="الصف" 
              isSelect 
              options={filterMetadata.stage ? GRADE_OPTIONS[filterMetadata.stage] : []} 
              value={filterMetadata.grade} 
              onChange={(v: string) => setFilterMetadata(p => ({...p, grade: v}))} 
              placeholder="اختر الصف" 
              icon={Layers} 
            />
            <MetadataField 
              label="المادة" 
              isSelect 
              options={SUBJECT_OPTIONS} 
              value={filterMetadata.subject} 
              onChange={(v: string) => setFilterMetadata(p => ({...p, subject: v}))} 
              placeholder="اختر المادة" 
              icon={BookOpen} 
            />
            <MetadataField 
              label="الترم" 
              isSelect 
              options={SEMESTER_OPTIONS} 
              value={filterMetadata.semester} 
              onChange={(v: string) => setFilterMetadata(p => ({...p, semester: v}))} 
              placeholder="الترم" 
              icon={CalendarDays} 
            />

            <button 
              onClick={() => setFilterMetadata({})} 
              className="p-3 bg-red-50 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-all border border-red-100 group"
              title="إعادة ضبط الفلترة"
            >
              <RotateCcw size={20} className="group-active:rotate-180 transition-transform" />
            </button>
          </div>

          <main className="flex-1 p-12 overflow-y-auto custom-scrollbar">
            <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {filteredQuestions.length > 0 ? filteredQuestions.map(q => {
                const isUsed = usedQuestionIds.has(q.id);
                return (
                  <div key={q.id} className={`group relative bg-white rounded-[2.5rem] border-2 transition-all p-2 flex flex-col shadow-sm hover:shadow-xl cursor-pointer ${isUsed ? 'border-green-500 bg-green-50/10' : 'border-slate-100 hover:border-blue-500'}`} onClick={() => setSelectedQuestionMenu(q.id)}>
                    <div className="aspect-video bg-slate-50 rounded-[2rem] overflow-hidden flex items-center justify-center p-6 relative">
                      <img src={q.imageContent} className="max-w-full max-h-full object-contain pointer-events-none" />
                      {isUsed && <div className="absolute top-4 right-4 bg-green-500 text-white p-1.5 rounded-full shadow-lg border-2 border-white"><Check size={14} strokeWidth={3} /></div>}
                      {selectedQuestionMenu === q.id && (
                        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-200">
                          <div className="bg-white rounded-3xl shadow-2xl overflow-hidden min-w-[200px]" onClick={e => e.stopPropagation()}>
                            <button onClick={() => { addQuestionToTest(q.id); setSelectedQuestionMenu(null); }} className="w-full flex items-center gap-3 px-6 py-4 text-sm font-black text-slate-700 hover:bg-blue-50 border-b border-slate-50"><Plus size={16} className="text-blue-600" /> {replacingSlotId ? 'استبدال بالسؤال' : 'إضافة للاختبار'}</button>
                            <button onClick={() => { setZoomedImage(q.imageContent); setSelectedQuestionMenu(null); }} className="w-full flex items-center gap-3 px-6 py-4 text-sm font-black text-slate-700 hover:bg-slate-50 border-b border-slate-50"><Monitor size={16} /> تكبير الصورة</button>
                            <button onClick={(e) => { deleteFromBank(e, q.id); setSelectedQuestionMenu(null); }} className="w-full flex items-center gap-3 px-6 py-4 text-sm font-black text-red-600 hover:bg-red-50"><Trash2 size={16} /> حذف الصورة</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }) : (
                <div className="col-span-full py-20 text-center">
                  <div className="w-20 h-20 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Database size={40} />
                  </div>
                  <h3 className="text-xl font-black text-slate-800">لا توجد صور تطابق البحث</h3>
                  <p className="text-slate-500 font-bold">جرب تغيير معايير الفلترة أو ارفع صوراً جديدة</p>
                </div>
              )}
            </div>
          </main>
        </div>
      )}

      {appStage === 'EDITING' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          <header className="h-auto py-3 sm:h-20 bg-white border-b sticky top-0 z-[60] px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between no-print shadow-sm shrink-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-3 sm:mb-0 w-full sm:w-auto justify-center sm:justify-between">
              <div className="flex items-center gap-4 sm:gap-6">
                <button onClick={() => handleSetAppStage('LANDING')} className="p-2 sm:p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"><ArrowRight size={20} /></button>
                <div className="flex flex-col">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{mode === DisplayMode.BOOKLET ? 'بيئة عمل البوكليت' : 'بيئة عمل الكروت'}</span>
                  <span className="text-xs sm:text-sm font-black text-slate-900 truncate max-w-[150px]">{activeProjectId ? savedProjects.find(p => p.id === activeProjectId)?.name : 'مشروع جديد'}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <button 
                onClick={() => setIsAdvancedEditMode(true)}
                className="flex items-center gap-2 px-3 py-2 bg-slate-100 text-slate-600 rounded-xl font-black text-xs border border-slate-200 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
              >
                <Palette size={18} />
                تعديل متقدم
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-3 relative">
              <button onClick={saveCurrentProject} className="flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-3 bg-blue-50 text-blue-600 rounded-xl font-black text-xs sm:text-sm border border-blue-100 shadow-sm hover:bg-blue-600 hover:text-white transition-all"><Save size={16} /> حفظ</button>
              <button onClick={() => handleSetAppStage('BANK')} className="flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-3 bg-green-50 text-green-600 rounded-xl font-black text-xs sm:text-sm border border-green-100 shadow-sm hover:bg-green-600 hover:text-white transition-all"><Database size={16} /> البنك</button>
              <button onClick={() => setShowExportMenu(!showExportMenu)} className={`flex items-center gap-2 px-4 py-2 sm:px-6 sm:py-3 rounded-2xl font-black text-xs sm:text-sm border-2 ${showExportMenu ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border-slate-200 shadow-sm'}`}><Download size={16} /> تصدير</button>
              {showExportMenu && (
                <div className="absolute top-full left-0 mt-2 w-48 bg-white border border-slate-200 rounded-[1.5rem] shadow-2xl overflow-hidden py-2 z-[70]">
                  <button onClick={exportToPDF} className="w-full flex items-center gap-3 px-4 py-3 text-sm font-black text-slate-700 hover:bg-blue-50 border-b border-slate-50"><FileText size={16} className="text-red-500" /> PDF</button>
                  <button onClick={() => window.print()} className="w-full flex items-center gap-3 px-4 py-3 text-sm font-black text-slate-700 hover:bg-slate-50"><Printer size={16} className="text-slate-400" /> طباعة</button>
                </div>
              )}
            </div>
          </header>

          <div className="flex-1 flex overflow-hidden">
            <aside className="w-16 sm:w-24 bg-white border-l no-print flex flex-col items-center py-8 gap-8 shadow-sm shrink-0 overflow-y-auto custom-scrollbar">
              <button onClick={handleAiAddPageClick} className="flex flex-col items-center gap-1 p-3 sm:p-4 bg-purple-50 text-purple-600 rounded-[1.5rem] hover:bg-purple-600 hover:text-white transition-all shadow-sm group" title="AI ADD PAGE">
                <Sparkles size={24} className="group-hover:animate-pulse" />
                <span className="text-[8px] font-black uppercase text-center tracking-tighter">AI ADD PAGE</span>
              </button>
              <button onClick={() => handleSetAppStage('BANK')} className="p-3 sm:p-4 bg-green-50 text-green-600 rounded-[1.5rem] hover:bg-green-600 hover:text-white transition-all" title="بنك الأسئلة"><Database size={24} /></button>
              <button onClick={() => setShowUploadWizard(true)} className="p-3 sm:p-4 bg-blue-600 text-white rounded-[1.5rem] hover:bg-blue-700 transition-all" title="رفع صور"><CloudUpload size={24} /></button>
              <div className="w-10 h-px bg-slate-100" />
              <button onClick={() => templateInputRef.current?.click()} className="p-3 sm:p-4 bg-indigo-50 text-indigo-600 rounded-[1.5rem] hover:bg-indigo-600 hover:text-white transition-all" title="رفع قالب"><ImageIcon size={24} /></button>
              <button onClick={autoDetectSlotsOnActivePage} disabled={isLoading || !currentData.templates[currentData.activePageIndex]} className="p-3 sm:p-4 bg-emerald-50 text-emerald-600 rounded-[1.5rem] hover:bg-emerald-600 hover:text-white transition-all shadow-sm disabled:opacity-30" title="اكتشاف آلي"><Wand2 size={24} /></button>
              <button onClick={addManualSlot} className="p-3 sm:p-4 bg-slate-50 text-slate-600 rounded-[1.5rem] hover:bg-slate-900 hover:text-white transition-all shadow-sm" title="إضافة منطقة"><Plus size={24} /></button>
            </aside>

            <main className="flex-1 overflow-y-auto p-4 sm:p-12 flex flex-col items-center bg-slate-100/30 custom-scrollbar">
              <div className="mb-6 sm:mb-8 flex items-center gap-2 sm:gap-3 no-print overflow-x-auto pb-4 max-w-full">
                {currentData.templates.map((_, i) => (
                  <div key={i} className="relative group">
                    <button onClick={() => setCurrentData(prev => ({ ...prev, activePageIndex: i }))} className={`relative min-w-[80px] h-10 px-3 rounded-xl font-black text-xs transition-all shadow-sm flex items-center justify-center gap-2 ${currentData.activePageIndex === i ? 'bg-blue-600 text-white scale-105' : 'bg-white text-slate-400 border border-slate-200'}`}>
                      {mode === DisplayMode.BOOKLET ? 'صفحة' : 'كارت'} {i + 1}
                    </button>
                    {currentData.templates.length > 1 && <button onClick={(e) => { e.stopPropagation(); deletePage(i); }} className="absolute -top-2 -right-2 bg-red-500 text-white w-6 h-6 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity z-20 flex items-center justify-center border-2 border-white"><X size={12} /></button>}
                  </div>
                ))}            
                <button onClick={addNewPage} className="w-10 h-10 rounded-xl bg-white border-2 border-dashed border-slate-200 text-slate-400 flex items-center justify-center hover:border-blue-400 shadow-sm shrink-0"><PlusSquare size={16} /></button>
              </div>

              <div 
                ref={el => pageRefs.current[currentData.activePageIndex] = el}
                className="bg-white shadow-2xl relative overflow-hidden transition-all"
                style={{ width: '100%', maxWidth: canvasSize.width, aspectRatio: mode === DisplayMode.BOOKLET ? '210 / 297' : '148 / 105' }}
              >
                {currentData.templates[currentData.activePageIndex] && <img src={currentData.templates[currentData.activePageIndex]!} className="absolute inset-0 w-full h-full object-fill pointer-events-none" />}
                <div className="absolute inset-0 z-10 pointer-events-none">
                  {currentData.placements[currentData.activePageIndex]?.map((slot, idx) => {
                    const container = pageRefs.current[currentData.activePageIndex];
                    const mmToPx = container ? container.offsetWidth / (mode === DisplayMode.BOOKLET ? 210 : 148) : 2;
                    const bleed = mmToPx * 1; 
                    const isSelected = selectedPlacementId === slot.id;

                    return (
                      <div 
                        key={slot.id} 
                        onClick={(e) => { e.stopPropagation(); setSelectedPlacementId(slot.id); }} 
                        className={`absolute pointer-events-auto transition-all ${isSelected ? 'ring-2 ring-blue-500 z-[100]' : slot.questionId ? 'border-0 bg-white shadow-sm' : 'border-2 border-dashed border-blue-200'}`} 
                        style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.width}%`, height: `${slot.height}%`, backgroundColor: '#ffffff' }} 
                        onMouseDown={(e) => { 
                          if(e.button !== 0) return; setSelectedPlacementId(slot.id);
                          const sX = e.clientX, sY = e.clientY, iX = slot.x, iY = slot.y; 
                          const move = (me: MouseEvent) => { 
                            const container = pageRefs.current[currentData.activePageIndex];
                            if (!container) return;
                            const cW = container.offsetWidth;
                            const cH = container.offsetHeight;
                            const dxPercent = ((me.clientX - sX) / cW) * 100;
                            const dyPercent = ((me.clientY - sY) / cH) * 100;
                            const next = [...currentData.placements]; 
                            next[currentData.activePageIndex][idx] = { 
                              ...slot, 
                              x: Math.max(0, Math.min(100 - slot.width, iX + dxPercent)), 
                              y: Math.max(0, Math.min(100 - slot.height, iY + dyPercent)) 
                            }; 
                            setCurrentData(prev => ({ ...prev, placements: next })); 
                          }; 
                          const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); }; 
                          window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); 
                        }}
                      >
                        {slot.questionId ? (
                          <div className="w-full h-full relative overflow-hidden bg-white" style={{ backgroundColor: '#ffffff' }}>
                            <img 
                              src={globalQuestions.find(q => q.id === slot.questionId)?.imageContent} 
                              className="pointer-events-none" 
                              style={{ 
                                width: `calc(100% + ${bleed * 2}px)`, 
                                height: `calc(100% + ${bleed * 2}px)`, 
                                top: `-${bleed}px`, 
                                left: `-${bleed}px`, 
                                position: 'absolute', 
                                maxWidth: 'none',
                                objectFit: slot.objectFit ?? 'contain',
                                backgroundColor: '#ffffff'
                              }} 
                            />
                          </div>
                        ) : (
                          isExporting ? (
                            <div className="w-full h-full bg-white" style={{ backgroundColor: '#ffffff' }} />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-blue-400 bg-white hover:bg-blue-50 transition-colors cursor-pointer" style={{ backgroundColor: '#ffffff' }} onClick={() => handleSetAppStage('BANK')}>
                              <Plus size={32} /><span className="text-[10px] font-black uppercase">اختيار من البنك</span>
                            </div>
                          )
                        )}
                        
                        {isSelected && (
                          <>
                            {['n','s','e','w','ne','nw','se','sw'].map(h => (
                              <div key={h} className={`absolute w-3 h-3 bg-white border-2 border-blue-600 rounded-full z-[110] shadow-md pointer-events-auto -translate-x-1/2 -translate-y-1/2 ${h.includes('n') ? 'top-0' : h.includes('s') ? 'top-full' : 'top-1/2'} ${h.includes('w') ? 'left-0' : h.includes('e') ? 'left-full' : 'left-1/2'}`} onMouseDown={(e) => handleResizeStart(e, slot.id, h)} style={{ cursor: h.includes('ne') || h.includes('sw') ? 'nesw-resize' : h.includes('nw') || h.includes('se') ? 'nwse-resize' : h.includes('n') || h.includes('s') ? 'ns-resize' : 'ew-resize' }} />
                            ))}
                            <div className="absolute -top-14 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-900/90 text-white p-1.5 rounded-2xl shadow-2xl backdrop-blur-md z-[120] border border-slate-700/50 min-w-max">
                              {slot.questionId ? (
                                <>
                                  <button onClick={(e) => { e.stopPropagation(); setReplacingSlotId(slot.id); handleSetAppStage('BANK'); }} className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/10 rounded-xl text-[10px] font-black"><Replace size={14} className="text-blue-400" /> تغيير السؤال</button>
                                  <div className="w-px h-4 bg-white/10" />
                                  <button 
                                    onClick={(e) => { 
                                      e.stopPropagation(); 
                                      const next = [...currentData.placements]; 
                                      const currentFit = next[currentData.activePageIndex][idx].objectFit ?? 'contain';
                                      next[currentData.activePageIndex][idx].objectFit = currentFit === 'contain' ? 'fill' : 'contain'; 
                                      setCurrentData(prev => ({ ...prev, placements: next })); 
                                    }} 
                                    className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/10 rounded-xl text-[10px] font-black"
                                    title="تغيير ملائمة الصورة للأبعاد"
                                  >
                                    <Maximize size={14} className="text-purple-400 animate-pulse" /> 
                                    {slot.objectFit === 'fill' ? "أبعاد متناسبة" : "ملء الإطار"}
                                  </button>
                                  <div className="w-px h-4 bg-white/10" />
                                  <button onClick={(e) => { e.stopPropagation(); if(confirm("تفريغ السؤال من الإطار؟")) { const next = [...currentData.placements]; next[currentData.activePageIndex][idx].questionId = undefined; setCurrentData(prev => ({ ...prev, placements: next })); } }} className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-yellow-500/20 rounded-xl text-[10px] font-black text-yellow-400"><X size={14} /> تفريغ الإطار</button>
                                  <div className="w-px h-4 bg-white/10" />
                                  <button onClick={(e) => { e.stopPropagation(); if(confirm("حذف السؤال والإطار بالكامل من الصفحة؟")) { deletePlacement(slot.id); } }} className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-red-500/20 rounded-xl text-[10px] font-black text-red-400"><Trash2 size={14} /> حذف الإطار بالكامل</button>
                                </>
                              ) : (
                                <>
                                  <button onClick={(e) => { e.stopPropagation(); setReplacingSlotId(slot.id); handleSetAppStage('BANK'); }} className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/10 rounded-xl text-[10px] font-black"><Plus size={14} className="text-emerald-400" /> اختيار سؤال</button>
                                  <div className="w-px h-4 bg-white/10" />
                                  <button onClick={(e) => { e.stopPropagation(); if(confirm("حذف هذا الإطار بالكامل؟")) { deletePlacement(slot.id); } }} className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-red-500/20 rounded-xl text-[10px] font-black text-red-500"><Trash2 size={14} /> حذف الإطار</button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                <svg className="absolute inset-0 w-full h-full pointer-events-none z-30">
                  {renderAnnotations(currentData.annotations[currentData.activePageIndex])}
                </svg>
              </div>
            </main>
          </div>
        </div>
      )}

      {/* Advanced Drawing Window (Modal) - يحاكي الصورة رقم 2 */}
      {isAdvancedEditMode && (
        <div className="fixed inset-0 z-[1000] bg-slate-200 flex flex-col animate-in fade-in duration-300 overflow-hidden">
          {/* Header */}
          <header className="h-10 bg-slate-100 border-b border-slate-300 px-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PencilRuler size={16} className="text-slate-600" />
              <span className="text-xs font-bold text-slate-700">Draw - {mode === DisplayMode.BOOKLET ? 'Booklet' : 'Cards'}</span>
            </div>
            <div className="flex gap-1">
              <button onClick={() => setIsAdvancedEditMode(false)} className="hover:bg-red-500 hover:text-white p-1 transition-colors text-slate-500">
                <Minimize size={18} />
              </button>
              <button onClick={() => setIsAdvancedEditMode(false)} className="hover:bg-red-500 hover:text-white p-1 transition-colors text-slate-500">
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="flex-1 flex overflow-hidden">
            {/* Sidebar (Tools) */}
            <aside className="w-12 bg-slate-50 border-r border-slate-300 flex flex-col items-center py-4 gap-2">
              <button onClick={() => setTool('SELECT')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'SELECT' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="تحديد"><MousePointer2 size={18} /></button>
              <button onClick={() => setTool('PEN')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'PEN' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="قلم"><Pencil size={18} /></button>
              <button onClick={() => setTool('TEXT')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'TEXT' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="نص"><Type size={18} /></button>
              <button onClick={() => setTool('ERASER')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'ERASER' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="ممحاة"><Eraser size={18} /></button>
              <div className="w-8 h-px bg-slate-300 my-1" />
              <button onClick={() => setTool('LINE')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'LINE' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="خط مستقيم"><Minus size={18} /></button>
              <button onClick={() => setTool('RECT')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'RECT' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="مستطيل"><Square size={18} /></button>
              <button onClick={() => setTool('CIRCLE')} className={`p-2 rounded hover:bg-slate-200 transition-all ${tool === 'CIRCLE' ? 'bg-blue-100 text-blue-600 border border-blue-300' : 'text-slate-600'}`} title="دائرة"><CircleIcon size={18} /></button>
              <div className="mt-auto flex flex-col gap-2">
                <button className="p-2 text-slate-400 hover:text-slate-600"><Undo2 size={18} /></button>
                <button className="p-2 text-slate-400 hover:text-slate-600"><Redo2 size={18} /></button>
              </div>
            </aside>

            {/* Canvas Area */}
            <main className="flex-1 overflow-auto bg-slate-400 p-8 flex justify-center items-start custom-scrollbar">
              <div 
                className={`bg-white shadow-2xl relative overflow-hidden flex-shrink-0 ${tool === 'PEN' ? 'cursor-crosshair' : (tool === 'TEXT' ? 'cursor-text' : 'cursor-default')}`}
                style={{ width: canvasSize.width, height: canvasSize.height }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onClick={handleCanvasClick}
              >
                {currentData.templates[currentData.activePageIndex] && <img src={currentData.templates[currentData.activePageIndex]!} className="absolute inset-0 w-full h-full object-fill pointer-events-none" />}
                <div className="absolute inset-0 z-10 pointer-events-none">
                  {currentData.placements[currentData.activePageIndex]?.map((slot) => {
                    const container = pageRefs.current[currentData.activePageIndex];
                    const mmToPx = container ? container.offsetWidth / (mode === DisplayMode.BOOKLET ? 210 : 148) : 2;
                    const bleed = mmToPx * 1; 
                    return (
                      <div key={slot.id} className="absolute border border-blue-500/10 bg-white" style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.width}%`, height: `${slot.height}%`, backgroundColor: '#ffffff' }}>
                        {slot.questionId && (
                           <img 
                             src={globalQuestions.find(q => q.id === slot.questionId)?.imageContent} 
                             style={{ 
                               width: `calc(100% + ${bleed * 2}px)`, 
                               height: `calc(100% + ${bleed * 2}px)`, 
                               top: `-${bleed}px`, 
                               left: `-${bleed}px`, 
                               position: 'absolute',
                               objectFit: slot.objectFit ?? 'contain',
                               backgroundColor: '#ffffff'
                             }} 
                           />
                        )}
                      </div>
                    );
                  })}
                </div>
                <svg className="absolute inset-0 w-full h-full pointer-events-none z-30">
                  {renderAnnotations(currentData.annotations[currentData.activePageIndex])}
                  {isDrawing && currentPath && <path d={currentPath} fill="none" stroke={drawColor} strokeWidth={brushWidth} strokeLinecap="round" />}
                  {tempShape && renderAnnotations([tempShape])}
                </svg>
              </div>
            </main>
          </div>

          {/* Footer Bar (Properties) */}
          <footer className="h-20 bg-slate-50 border-t border-slate-300 px-8 flex items-center justify-between">
            <div className="flex items-center gap-8">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Color</span>
                <div className="flex gap-1">
                  {DRAW_COLORS.map(c => (
                    <button key={c.value} onClick={() => setDrawColor(c.value)} className={`w-6 h-6 rounded border ${drawColor === c.value ? 'ring-2 ring-blue-500 scale-110 shadow-sm' : 'border-slate-300 hover:scale-105'}`} style={{ backgroundColor: c.value }} />
                  ))}
                  <input type="color" value={drawColor} onChange={e => setDrawColor(e.target.value)} className="w-6 h-6 rounded border-none p-0 cursor-pointer" />
                </div>
              </div>
              
              <div className="h-10 w-px bg-slate-300" />
              
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Width: {brushWidth}</span>
                <div className="flex items-center gap-3">
                  <input type="range" min="1" max="20" value={brushWidth} onChange={e => setBrushWidth(parseInt(e.target.value))} className="w-24 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                  <span className="text-xs font-bold text-slate-600 min-w-[20px]">{brushWidth}</span>
                </div>
              </div>

              <div className="h-10 w-px bg-slate-300" />

              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Outline: 0</span>
                <div className="flex items-center gap-2">
                   <div className="w-8 h-4 bg-white border border-slate-300 rounded shadow-inner" />
                   <Settings2 size={14} className="text-slate-400" />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button onClick={() => setIsAdvancedEditMode(false)} className="px-6 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-50 shadow-sm transition-colors">Cancel</button>
              <button onClick={() => { setIsAdvancedEditMode(false); setNotification({message: 'تم حفظ التعديلات', type: 'success'}); setTimeout(()=>setNotification(null), 2000); }} className="px-8 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-md hover:bg-blue-700 transition-all">OK</button>
            </div>
          </footer>
        </div>
      )}

      {isProcessingQuestions && (
        <div className="fixed inset-0 z-[600] bg-slate-900/95 backdrop-blur-xl flex flex-col items-center justify-center text-white p-8">
          <CloudUpload size={64} className="animate-bounce mb-8" />
          <h2 className="text-4xl font-black mb-4 tracking-tight text-center">{processingStatus}</h2>
          <div className="w-full max-w-2xl bg-slate-800 h-6 rounded-full overflow-hidden border-4 border-slate-700 p-1 shadow-2xl">
            <div className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 rounded-full transition-all duration-700" style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>
      )}

      {showUploadWizard && (
        <div className="fixed inset-0 z-[500] bg-slate-900/80 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-5xl rounded-[3.5rem] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
            <div className="p-10 border-b flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-4 text-blue-600"><CloudUpload size={32} /><h3 className="text-3xl font-black tracking-tight">تصنيف الأسئلة الجديدة</h3></div>
              <button onClick={() => setShowUploadWizard(false)} className="p-4 bg-white text-slate-400 rounded-2xl hover:bg-red-50 hover:text-red-500 border border-slate-100 transition-all"><X size={28} /></button>
            </div>
            <div className="p-10 overflow-y-auto max-h-[75vh] custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-10">
                <MetadataField label="المرحلة" isSelect options={STAGE_OPTIONS} value={uploadMetadata.stage} onChange={(v: string) => setUploadMetadata(p => ({...p, stage: v, grade: ''}))} icon={GraduationCap} />
                <MetadataField label="الصف" isSelect options={uploadMetadata.stage ? GRADE_OPTIONS[uploadMetadata.stage] : []} value={uploadMetadata.grade} onChange={(v: string) => setUploadMetadata(p => ({...p, grade: v}))} icon={Layers} />
                <MetadataField label="المادة" isSelect options={SUBJECT_OPTIONS} value={uploadMetadata.subject} onChange={(v: string) => setUploadMetadata(p => ({...p, subject: v}))} icon={BookOpen} />
                <MetadataField label="الترم" isSelect options={SEMESTER_OPTIONS} value={uploadMetadata.semester} onChange={(v: string) => setUploadMetadata(p => ({...p, semester: v}))} icon={CalendarDays} />
              </div>
              <div className="bg-blue-50 border-4 border-dashed border-blue-200 rounded-[2.5rem] p-12 flex flex-col items-center justify-center gap-4 hover:border-blue-400 cursor-pointer transition-all" onClick={() => fileInputRef.current?.click()}>
                <CloudUpload size={48} className="text-blue-600" />
                <p className="text-2xl font-black text-slate-800 text-center">اضغط لرفع الصور الأصلية للبنك</p>
                <p className="text-slate-500 font-bold text-sm text-center">سيتم حفظها بتصنيفك المختار</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <input type="file" ref={fileInputRef} onChange={e => e.target.files && handleGlobalQuestionUpload(e.target.files)} multiple className="hidden" accept="image/*" />
      <input type="file" ref={templateInputRef} onChange={e => e.target.files && (async () => {
        const files = Array.from(e.target.files!) as File[];
        if(files.length > 0) { const b64 = await fileToBase64(files[0]); setCurrentData(prev => ({ ...prev, templates: prev.templates.map((t, i) => i === prev.activePageIndex ? b64 : t) })); }
        if (templateInputRef.current) templateInputRef.current.value = "";
      })()} className="hidden" accept="image/*" />

      {isExporting && (
        <div className="fixed inset-0 z-[600] bg-slate-900/90 backdrop-blur-md flex flex-col items-center justify-center text-white">
          <Loader2 size={64} className="animate-spin text-blue-500 mb-8" />
          <h2 className="text-3xl font-black mb-2">جاري التصدير... {exportProgress}%</h2>
        </div>
      )}

      {notification && (
        <div className={`fixed top-4 right-4 z-[2000] px-6 py-3 rounded-full shadow-lg text-white font-bold text-sm ${notification.type === 'success' ? 'bg-green-500' : 'bg-red-500'} animate-in fade-in slide-in-from-right-full duration-300`}>
          {notification.message}
        </div>
      )}

      <ZoomModal imageUrl={zoomedImage} onClose={() => setZoomedImage(null)} />

      {showAiAddPageModal && (
        <div className="fixed inset-0 z-[500] bg-slate-900/80 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-5xl rounded-[3.5rem] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
            <div className="p-10 border-b flex items-center justify-between bg-slate-50/50" dir="rtl">
              <div className="flex items-center gap-4 text-purple-600">
                <Sparkles size={32} />
                <h3 className="text-3xl font-black tracking-tight">استخراج الأسئلة بالذكاء الاصطناعي (AI ADD PAGE)</h3>
              </div>
              <button onClick={() => setShowAiAddPageModal(false)} className="p-4 bg-white text-slate-400 rounded-2xl hover:bg-red-50 hover:text-red-500 border border-slate-100 transition-all"><X size={28} /></button>
            </div>
            <div className="p-10 overflow-y-auto max-h-[75vh] custom-scrollbar" dir="rtl">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-10 text-right">
                <MetadataField label="المرحلة" isSelect options={STAGE_OPTIONS} value={aiUploadMetadata.stage} onChange={(v: string) => setAiUploadMetadata(p => ({...p, stage: v, grade: ''}))} icon={GraduationCap} />
                <MetadataField label="الصف" isSelect options={aiUploadMetadata.stage ? GRADE_OPTIONS[aiUploadMetadata.stage] : []} value={aiUploadMetadata.grade} onChange={(v: string) => setAiUploadMetadata(p => ({...p, grade: v}))} icon={Layers} />
                <MetadataField label="المادة" isSelect options={SUBJECT_OPTIONS} value={aiUploadMetadata.subject} onChange={(v: string) => setAiUploadMetadata(p => ({...p, subject: v}))} icon={BookOpen} />
                <MetadataField label="الترم" isSelect options={SEMESTER_OPTIONS} value={aiUploadMetadata.semester} onChange={(v: string) => setAiUploadMetadata(p => ({...p, semester: v}))} icon={CalendarDays} />
              </div>

              {aiSelectedImages.length === 0 ? (
                <div className="bg-purple-50/50 border-4 border-dashed border-purple-200 rounded-[2.5rem] p-12 flex flex-col items-center justify-center gap-4 hover:border-purple-400 cursor-pointer transition-all" onClick={() => aiFileInputRef.current?.click()}>
                  <CloudUpload size={48} className="text-purple-600 animate-pulse" />
                  <p className="text-2xl font-black text-slate-800 text-center">اضغط لرفع صورة ورقة الأسئلة</p>
                  <p className="text-slate-500 font-bold text-sm text-center">سيقوم الـ AI بالتعرف على كل سؤال على حدة وقصه وحفظه بالترتيب</p>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  <div className="flex flex-wrap gap-4 items-center justify-between bg-purple-50 p-6 rounded-3xl" dir="rtl">
                    <div className="text-purple-950 font-black text-sm">تم اختيار {aiSelectedImages.length} صفحات للتحليل</div>
                    <div className="flex gap-2">
                      <button onClick={() => setAiSelectedImages([])} className="px-5 py-2.5 bg-red-100 text-red-700 rounded-xl text-xs font-black hover:bg-red-200 transition-all">إعادة اختيار</button>
                      <button onClick={processAiExtraction} className="px-6 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-black shadow-lg hover:bg-purple-700 transition-all flex items-center gap-2">✨ ابدأ استخراج الأسئلة بالـ AI</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {aiSelectedImages.map((src, idx) => (
                      <div key={idx} className="relative aspect-[3/4] bg-slate-100 rounded-2xl overflow-hidden border border-slate-200">
                        <img src={src} className="w-full h-full object-cover" />
                        <div className="absolute top-2 right-2 bg-slate-900/60 text-white w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center">{idx + 1}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <input type="file" ref={aiFileInputRef} onChange={e => e.target.files && handleAiUploadSelect(e.target.files)} multiple className="hidden" accept="image/*" />
    </div>
  );
};

export default App;