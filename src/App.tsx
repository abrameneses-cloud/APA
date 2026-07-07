import { useState, useEffect, useRef, ChangeEvent } from 'react';
import { 
  motion, 
  AnimatePresence 
} from 'motion/react';
import { 
  FileText, 
  Folder, 
  UploadCloud, 
  BookOpen, 
  CheckCircle, 
  AlertTriangle, 
  XCircle, 
  Sparkles, 
  ArrowRight, 
  LogOut, 
  ExternalLink, 
  FileCheck, 
  ChevronRight, 
  Loader2, 
  Layers, 
  Award, 
  RefreshCw, 
  HelpCircle,
  Download,
  FileDown
} from 'lucide-react';
import { User } from 'firebase/auth';
import { 
  DriveFile, 
  AnalysisResult, 
  LoadingStep 
} from './types';
import { 
  initAuth, 
  googleSignIn, 
  googleSignOut 
} from './lib/firebaseAuth';
import { 
  findFolder, 
  createFolder, 
  listFiles, 
  exportGoogleDocAsText, 
  downloadFileAsBase64, 
  uploadFileToDrive, 
  createGoogleDocFromHTML,
  uploadBlobToDrive
} from './lib/googleDrive';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Google Drive state
  const [isCheckingFolder, setIsCheckingFolder] = useState(false);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);

  // File Upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Analysis state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingSteps, setLoadingSteps] = useState<LoadingStep[]>([]);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<'summary' | 'alignment' | 'apa' | 'preview'>('summary');
  
  // Save Diagnostic state
  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [savedDocLink, setSavedDocLink] = useState<string | null>(null);
  const [isSavingDocxDrive, setIsSavingDocxDrive] = useState(false);
  const [savedDocxDriveLink, setSavedDocxDriveLink] = useState<string | null>(null);
  const [isSavingPdfDrive, setIsSavingPdfDrive] = useState(false);
  const [savedPdfDriveLink, setSavedPdfDriveLink] = useState<string | null>(null);

  // Global Error state
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize Firebase Auth on app mount
  useEffect(() => {
    initAuth(
      (user, cachedToken) => {
        setUser(user);
        setToken(cachedToken);
        setNeedsAuth(false);
        checkDriveFolder(cachedToken);
      },
      () => {
        setNeedsAuth(true);
      }
    );
  }, []);

  // Fetch or check 'Investigación AI' folder in Google Drive
  const checkDriveFolder = async (accessToken: string) => {
    setIsCheckingFolder(true);
    setErrorMsg(null);
    try {
      const folder = await findFolder(accessToken, 'Investigación AI');
      if (folder) {
        setFolderId(folder);
        loadFolderFiles(accessToken, folder);
      } else {
        setFolderId(null);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo verificar tu Google Drive. Intenta iniciar sesión de nuevo.');
    } finally {
      setIsCheckingFolder(false);
    }
  };

  // Create the 'Investigación AI' folder
  const handleCreateFolder = async () => {
    if (!token) return;
    setIsCheckingFolder(true);
    setErrorMsg(null);
    try {
      const newFolderId = await createFolder(token, 'Investigación AI');
      setFolderId(newFolderId);
      loadFolderFiles(token, newFolderId);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('Error al crear la carpeta en Google Drive.');
    } finally {
      setIsCheckingFolder(false);
    }
  };

  // Load files inside the folder
  const loadFolderFiles = async (accessToken: string, targetFolderId: string) => {
    setIsLoadingFiles(true);
    setErrorMsg(null);
    try {
      const driveFiles = await listFiles(accessToken, targetFolderId);
      // Filter by relevant types: Google Docs, PDF, DOCX, DOC, TXT, RTF
      const filtered = driveFiles.filter(f => 
        f.mimeType === 'application/vnd.google-apps.document' || 
        f.mimeType === 'application/pdf' || 
        f.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        f.mimeType === 'application/msword' ||
        f.mimeType === 'text/plain' ||
        f.mimeType === 'application/rtf' ||
        f.mimeType === 'text/rtf' ||
        f.mimeType === 'application/x-rtf'
      );
      setFiles(filtered);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudieron cargar los archivos de tu carpeta.');
    } finally {
      setIsLoadingFiles(false);
    }
  };

  // Handle Google Sign-in
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setErrorMsg(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        checkDriveFolder(result.accessToken);
      }
    } catch (err: any) {
      console.error('Login error:', err);
      setErrorMsg('Error de conexión con Google. Asegúrate de dar los permisos necesarios.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Sign-out
  const handleLogout = async () => {
    try {
      await googleSignOut();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setFolderId(null);
      setFiles([]);
      setSelectedFile(null);
      setAnalysisResult(null);
      setSavedDocLink(null);
    } catch (err: any) {
      console.error('Logout error:', err);
    }
  };

  // Trigger file selection for upload
  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  // Handle Local File Upload to Google Drive (with auto-conversion to Google Doc for DOCX/DOC)
  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !token || !folderId) return;
    
    const file = fileList[0];
    const extension = file.name.split('.').pop()?.toLowerCase();
    
    // Validate file type
    const isDocx = extension === 'docx' || extension === 'doc';
    const isPdf = extension === 'pdf';
    const isTxt = extension === 'txt';
    const isRtf = extension === 'rtf';

    if (!isDocx && !isPdf && !isTxt && !isRtf) {
      setErrorMsg('Solo se admiten archivos .docx, .doc, .pdf, .txt y .rtf');
      return;
    }

    setIsUploading(true);
    setUploadStatus(`Subiendo "${file.name}" a tu carpeta 'Investigación AI'...`);
    setErrorMsg(null);

    try {
      // If it's a DOCX/DOC, TXT or RTF file, convert it to Google Doc on Google Drive upload
      const convert = isDocx || isTxt || isRtf;
      const uploaded = await uploadFileToDrive(token, folderId, file, convert);
      
      setUploadStatus('¡Subida completada con éxito!');
      
      // Refresh file list and auto-select
      await loadFolderFiles(token, folderId);
      setSelectedFile(uploaded);
      
      setTimeout(() => setUploadStatus(null), 3000);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('Error al subir el archivo a Google Drive.');
      setUploadStatus(null);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Run Methodological and APA Analysis using Gemini API via full-stack endpoint
  const handleStartAnalysis = async () => {
    if (!token || !selectedFile) return;

    setIsAnalyzing(true);
    setAnalysisResult(null);
    setSavedDocLink(null);
    setErrorMsg(null);

    // Set up step-by-step progress loading states
    const steps: LoadingStep[] = [
      { id: 1, label: 'Descargando manuscrito de Google Drive...', status: 'loading' },
      { id: 2, label: 'Extrayendo texto y procesando formato...', status: 'idle' },
      { id: 3, label: 'Analizando consistencia entre Problema, Preguntas y Objetivos...', status: 'idle' },
      { id: 4, label: 'Evaluando hipótesis y marco metodológico...', status: 'idle' },
      { id: 5, label: 'Auditando citas y referencias según APA 7ma Edición...', status: 'idle' },
      { id: 6, label: 'Generando informe y plan de acción...', status: 'idle' }
    ];
    setLoadingSteps(steps);

    const updateStepStatus = (stepId: number, status: 'loading' | 'success' | 'error') => {
      setLoadingSteps(prev => prev.map(s => {
        if (s.id === stepId) return { ...s, status };
        if (status === 'success' && s.id === stepId + 1) return { ...s, status: 'loading' };
        return s;
      }));
    };

    try {
      // Step 1: Download or Export Text
      let fileText = '';
      let fileData = '';

      if (selectedFile.mimeType === 'application/vnd.google-apps.document') {
        fileText = await exportGoogleDocAsText(token, selectedFile.id);
      } else if (selectedFile.mimeType === 'application/pdf') {
        fileData = await downloadFileAsBase64(token, selectedFile.id);
      } else if (selectedFile.mimeType === 'text/plain') {
        const base64 = await downloadFileAsBase64(token, selectedFile.id);
        try {
          fileText = decodeURIComponent(escape(atob(base64)));
        } catch {
          fileText = atob(base64);
        }
      } else if (
        selectedFile.mimeType === 'application/rtf' || 
        selectedFile.mimeType === 'text/rtf' || 
        selectedFile.mimeType === 'application/x-rtf'
      ) {
        updateStepStatus(1, 'error');
        throw new Error('Por favor, convierte este archivo RTF a Documento de Google en tu Drive para poder extraer el texto con precisión.');
      } else if (selectedFile.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || selectedFile.mimeType === 'application/msword') {
        // Since it's a docx/doc file that hasn't been converted yet, suggest converting it
        // Note: files uploaded through our UI are converted automatically, but if they pre-existed in drive, we handle downloading or we inform the user
        updateStepStatus(1, 'error');
        throw new Error('Por favor, convierte este archivo Word a Documento de Google en tu Drive para poder extraer el texto.');
      }

      updateStepStatus(1, 'success'); // Download success, moving to step 2

      // Simulate a small visual transition for text processing
      await new Promise(r => setTimeout(r, 1000));
      updateStepStatus(2, 'success');

      // Moving to Gemini Analysis APIs
      await new Promise(r => setTimeout(r, 800));
      updateStepStatus(3, 'success');

      await new Promise(r => setTimeout(r, 800));
      updateStepStatus(4, 'success');

      await new Promise(r => setTimeout(r, 800));
      updateStepStatus(5, 'success');

      // Call our backend API /api/analyze
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.mimeType,
          fileText: fileText || undefined,
          fileData: fileData || undefined
        })
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.error || 'Error en la petición de análisis.');
      }

      const result: AnalysisResult = await response.json();
      setAnalysisResult(result);
      updateStepStatus(6, 'success');
      setActiveTab('summary');
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Ocurrió un error inesperado al realizar el diagnóstico.');
      // Mark current active step as failed
      setLoadingSteps(prev => prev.map(s => s.status === 'loading' ? { ...s, status: 'error' } : s));
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Save the generated HTML diagnostic report back to Google Drive as a formatted Doc
  const handleSaveDiagnosticToDrive = async () => {
    if (!token || !folderId || !analysisResult || !selectedFile) return;

    // Explicit confirmation before mutating Google Drive contents (MANDATORY requirement)
    const confirmed = window.confirm(
      `¿Deseas guardar el informe de diagnóstico para "${selectedFile.name}" en tu carpeta 'Investigación AI'? Esto creará un nuevo Documento de Google.`
    );
    if (!confirmed) return;

    setIsSavingDoc(true);
    setSavedDocLink(null);
    setErrorMsg(null);

    try {
      const docName = `Diagnóstico - ${selectedFile.name.replace(/\.[^/.]+$/, "")} - AI`;
      const doc = await createGoogleDocFromHTML(token, folderId, docName, analysisResult.htmlReport);
      
      setSavedDocLink(doc.webViewLink || doc.alternateLink || `https://docs.google.com/document/d/${doc.id}/edit`);
      
      // Refresh folder files list to show the new diagnostic document
      loadFolderFiles(token, folderId);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo guardar el informe en Google Drive.');
    } finally {
      setIsSavingDoc(false);
    }
  };

  // Helper to wrap HTML for Microsoft Word
  const getWordHtmlString = (htmlContent: string) => {
    return `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" 
            xmlns:w="urn:schemas-microsoft-com:office:word" 
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>Informe de Diagnóstico Metodológico y Normas APA 7</title>
        <style>
          body {
            font-family: 'Times New Roman', Times, serif;
            line-height: 1.6;
            color: #121212;
            margin: 1in;
          }
          h1, h2, h3, h4 {
            font-family: Arial, sans-serif;
            color: #1a202c;
          }
          h1 { font-size: 22pt; text-align: center; margin-bottom: 24pt; border-bottom: 1.5pt solid #1a202c; padding-bottom: 6pt; }
          h2 { font-size: 16pt; margin-top: 24pt; margin-bottom: 12pt; border-bottom: 1pt solid #e2e8f0; padding-bottom: 4pt; }
          h3 { font-size: 13pt; margin-top: 18pt; margin-bottom: 6pt; }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 12pt;
            margin-bottom: 18pt;
          }
          th, td {
            border: 1px solid #cbd5e1;
            padding: 8px;
            text-align: left;
            font-size: 10.5pt;
          }
          th {
            background-color: #f8fafc;
            font-weight: bold;
          }
          .correct { background-color: #d1fae5; color: #065f46; }
          .warning { background-color: #fef3c7; color: #92400e; }
          .error { background-color: #fee2e2; color: #991b1b; }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
      </html>
    `;
  };

  // Local DOCX download and auto-save to Drive
  const handleDownloadLocalDocx = async () => {
    if (!analysisResult) return;
    const wordContent = getWordHtmlString(analysisResult.htmlReport);
    const blob = new Blob(['\ufeff' + wordContent], { type: 'application/msword' });
    const fileName = `Diagnostico - ${selectedFile?.name.replace(/\.[^/.]+$/, "") || 'informe'}.doc`;

    // Local download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Auto-save to Google Drive in background
    if (token && folderId) {
      setIsSavingDocxDrive(true);
      setErrorMsg(null);
      try {
        const result = await uploadBlobToDrive(token, folderId, blob, fileName, 'application/msword');
        setSavedDocxDriveLink(result.webViewLink || result.alternateLink || null);
        loadFolderFiles(token, folderId);
      } catch (err: any) {
        console.error(err);
        setErrorMsg('Se descargó localmente, pero no se pudo guardar una copia en tu Google Drive.');
      } finally {
        setIsSavingDocxDrive(false);
      }
    }
  };

  // Local PDF download using html2pdf.js and auto-save to Drive
  const handleDownloadLocalPdf = async () => {
    if (!analysisResult) return;
    
    if (!(window as any).html2pdf) {
      setErrorMsg('La biblioteca de PDF se está cargando. Intenta de nuevo en unos segundos.');
      return;
    }

    const element = document.createElement('div');
    element.className = 'p-10 bg-white text-black font-serif prose max-w-none';
    element.style.position = 'absolute';
    element.style.left = '-9999px';
    element.style.top = '0';
    element.style.width = '800px';
    element.innerHTML = analysisResult.htmlReport;
    document.body.appendChild(element);

    const options = {
      margin:       [12, 12, 12, 12],
      filename:     `Diagnostico - ${selectedFile?.name.replace(/\.[^/.]+$/, "") || 'informe'}.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, useCORS: true, logging: false },
      jsPDF:        { unit: 'mm', format: 'letter', orientation: 'portrait' }
    };

    try {
      // Local download
      await (window as any).html2pdf().from(element).set(options).save();

      // Auto-save to Google Drive in background
      if (token && folderId) {
        setIsSavingPdfDrive(true);
        setErrorMsg(null);
        try {
          const pdfBlob = await (window as any).html2pdf().from(element).set(options).output('blob');
          const fileName = `Diagnostico - ${selectedFile?.name.replace(/\.[^/.]+$/, "") || 'informe'}.pdf`;
          const result = await uploadBlobToDrive(token, folderId, pdfBlob, fileName, 'application/pdf');
          setSavedPdfDriveLink(result.webViewLink || result.alternateLink || null);
          loadFolderFiles(token, folderId);
        } catch (err: any) {
          console.error(err);
          setErrorMsg('Se descargó localmente, pero no se pudo guardar la copia PDF en tu Google Drive.');
        } finally {
          setIsSavingPdfDrive(false);
        }
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo generar la descarga de PDF.');
    } finally {
      if (document.body.contains(element)) {
        document.body.removeChild(element);
      }
    }
  };

  // Save Word (.doc) to Google Drive in 'Investigación AI' folder
  const handleSaveDocxToDrive = async () => {
    if (!token || !folderId || !analysisResult || !selectedFile) return;

    const confirmed = window.confirm(
      `¿Deseas guardar el informe en formato Word (.doc) en tu carpeta 'Investigación AI' de Google Drive?`
    );
    if (!confirmed) return;

    setIsSavingDocxDrive(true);
    setSavedDocxDriveLink(null);
    setErrorMsg(null);

    try {
      const wordContent = getWordHtmlString(analysisResult.htmlReport);
      const blob = new Blob(['\ufeff' + wordContent], { type: 'application/msword' });
      const fileName = `Diagnostico - ${selectedFile.name.replace(/\.[^/.]+$/, "")} - AI.doc`;
      
      const result = await uploadBlobToDrive(token, folderId, blob, fileName, 'application/msword');
      setSavedDocxDriveLink(result.webViewLink || result.alternateLink || null);
      
      // Refresh files list
      loadFolderFiles(token, folderId);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo guardar el archivo Word (.doc) en Google Drive.');
    } finally {
      setIsSavingDocxDrive(false);
    }
  };

  // Save PDF (.pdf) to Google Drive in 'Investigación AI' folder
  const handleSavePdfToDrive = async () => {
    if (!token || !folderId || !analysisResult || !selectedFile) return;

    if (!(window as any).html2pdf) {
      setErrorMsg('La biblioteca de PDF se está cargando. Intenta de nuevo en unos segundos.');
      return;
    }

    const confirmed = window.confirm(
      `¿Deseas guardar el informe en formato PDF (.pdf) en tu carpeta 'Investigación AI' de Google Drive?`
    );
    if (!confirmed) return;

    setIsSavingPdfDrive(true);
    setSavedPdfDriveLink(null);
    setErrorMsg(null);

    const element = document.createElement('div');
    element.className = 'p-10 bg-white text-black font-serif prose max-w-none';
    element.style.position = 'absolute';
    element.style.left = '-9999px';
    element.style.top = '0';
    element.style.width = '800px';
    element.innerHTML = analysisResult.htmlReport;
    document.body.appendChild(element);

    const options = {
      margin:       [12, 12, 12, 12],
      filename:     `Diagnostico - ${selectedFile.name.replace(/\.[^/.]+$/, "")} - AI.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, useCORS: true, logging: false },
      jsPDF:        { unit: 'mm', format: 'letter', orientation: 'portrait' }
    };

    try {
      const pdfBlob = await (window as any).html2pdf().from(element).set(options).output('blob');
      const fileName = `Diagnostico - ${selectedFile.name.replace(/\.[^/.]+$/, "")} - AI.pdf`;

      const result = await uploadBlobToDrive(token, folderId, pdfBlob, fileName, 'application/pdf');
      setSavedPdfDriveLink(result.webViewLink || result.alternateLink || null);

      // Refresh files list
      loadFolderFiles(token, folderId);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo generar y subir el archivo PDF a Google Drive.');
    } finally {
      if (document.body.contains(element)) {
        document.body.removeChild(element);
      }
      setIsSavingPdfDrive(false);
    }
  };

  // Helper to format file sizes
  const formatBytes = (bytesStr?: string) => {
    if (!bytesStr) return 'GDoc';
    const bytes = parseInt(bytesStr, 10);
    if (isNaN(bytes)) return 'GDoc';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getStatusIcon = (status: 'correct' | 'warning' | 'error') => {
    switch (status) {
      case 'correct':
        return <CheckCircle className="w-5 h-5 text-emerald-500" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-500" />;
      case 'error':
        return <XCircle className="w-5 h-5 text-rose-500" />;
    }
  };

  const getStatusClass = (status: 'correct' | 'warning' | 'error') => {
    switch (status) {
      case 'correct':
        return 'bg-emerald-50 border-emerald-100 text-emerald-800';
      case 'warning':
        return 'bg-amber-50 border-amber-100 text-amber-800';
      case 'error':
        return 'bg-rose-50 border-rose-100 text-rose-800';
    }
  };

  const getStatusLabel = (status: 'correct' | 'warning' | 'error') => {
    switch (status) {
      case 'correct':
        return 'Consistente / Cumple';
      case 'warning':
        return 'Requiere revisión';
      case 'error':
        return 'Inconsistencia crítica';
    }
  };

  return (
    <div id="app-root" className="min-h-screen bg-[#FDFCFB] text-[#121212] font-serif selection:bg-[#EFECE7]">
      {/* GLOBAL HEADER */}
      <header className="sticky top-0 z-40 bg-[#FDFCFB]/90 backdrop-blur-md border-b border-[#E5E5E5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="p-2 border border-[#121212] text-[#121212]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-xl font-display font-bold text-[#121212] tracking-tight uppercase leading-none">
                Methodos AI
              </h1>
              <p className="text-[10px] text-[#888888] font-sans uppercase tracking-[0.2em] mt-1.5 hidden sm:block">
                Asesor Académico de Alineación Metodológica • Normas APA 7ª Ed.
              </p>
            </div>
          </div>

          {user && (
            <div className="flex items-center space-x-4">
              <div className="hidden md:flex flex-col items-end">
                <span className="text-xs font-sans font-semibold text-[#121212] tracking-tight">{user.displayName}</span>
                <span className="text-[9px] text-[#888888] font-sans uppercase tracking-widest">{user.email}</span>
              </div>
              {user.photoURL ? (
                <img 
                  src={user.photoURL} 
                  alt={user.displayName || 'Avatar'} 
                  className="w-9 h-9 rounded-full border border-[#E5E5E5]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#121212] text-[#FDFCFB] flex items-center justify-center font-sans font-bold text-xs">
                  {user.displayName?.charAt(0) || 'U'}
                </div>
              )}
              <button 
                onClick={handleLogout}
                className="p-2 border border-[#E5E5E5] hover:border-[#121212] hover:bg-[#F9F7F2] text-[#888888] hover:text-[#121212] transition-colors"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {errorMsg && (
          <div className="mb-8 p-4 bg-[#FDFCFB] border-l-4 border-rose-600 border-t border-b border-r border-[#E5E5E5] text-sm flex items-start space-x-3">
            <XCircle className="w-5 h-5 mt-0.5 shrink-0 text-rose-600" />
            <div className="flex-1">
              <p className="font-sans font-bold text-xs uppercase tracking-wider text-[#121212]">Ocurrió un inconveniente</p>
              <p className="text-[#121212]/80 font-serif mt-1">{errorMsg}</p>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-[#888888] hover:text-[#121212] font-sans font-semibold text-xs uppercase tracking-wider">
              Descartar
            </button>
          </div>
        )}

        {/* 1. NOT LOGGED IN SPLASH SCREEN */}
        {needsAuth ? (
          <div className="max-w-3xl mx-auto my-12">
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-[#F9F7F2] border border-[#E5E5E5] overflow-hidden"
            >
              <div className="p-8 sm:p-12 text-center">
                <div className="inline-flex p-3 border border-[#121212] text-[#121212] mb-6">
                  <Layers className="w-10 h-10" />
                </div>
                
                <h2 className="text-3xl sm:text-4xl font-display font-light italic text-[#121212] mb-6 sm:px-6 leading-tight">
                  Optimiza la Consistencia de tu Investigación Académica
                </h2>
                
                <p className="text-[#121212]/85 text-sm font-serif mb-10 max-w-2xl mx-auto leading-relaxed">
                  Conéctate de forma segura a tu cuenta de Google Drive para analizar la alineación metodológica de tus tesis, artículos o protocolos. Extrae y audita la coherencia interna de tus variables y el riguroso cumplimiento de las normas APA 7ª Edición.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#E5E5E5] border border-[#E5E5E5] mb-10">
                  <div className="p-6 bg-white text-left">
                    <Sparkles className="w-5 h-5 text-[#121212] mb-3" />
                    <h3 className="font-sans font-bold text-[10px] uppercase tracking-[0.15em] text-[#121212]">Coherencia Interna</h3>
                    <p className="text-xs text-[#888888] mt-2 leading-relaxed font-serif">Verifica la alineación lógica entre Problema, Preguntas, Objetivos, Hipótesis y Metodología.</p>
                  </div>
                  <div className="p-6 bg-white text-left">
                    <FileCheck className="w-5 h-5 text-[#121212] mb-3" />
                    <h3 className="font-sans font-bold text-[10px] uppercase tracking-[0.15em] text-[#121212]">Auditoría APA 7</h3>
                    <p className="text-xs text-[#888888] mt-2 leading-relaxed font-serif">Identifica fallos estructurales, citas mal formateadas y vacíos en tu lista de referencias.</p>
                  </div>
                  <div className="p-6 bg-white text-left">
                    <Folder className="w-5 h-5 text-[#121212] mb-3" />
                    <h3 className="font-sans font-bold text-[10px] uppercase tracking-[0.15em] text-[#121212]">Guardado en Drive</h3>
                    <p className="text-xs text-[#888888] mt-2 leading-relaxed font-serif">Almacena el informe de diagnóstico directamente como un Documento nuevo en tu carpeta de investigación.</p>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center pt-2">
                  <button 
                    onClick={handleLogin}
                    disabled={isLoggingIn}
                    className="gsi-material-button min-h-[44px] cursor-pointer"
                  >
                    <div className="gsi-material-button-state"></div>
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block" }}>
                          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                          <path fill="none" d="M0 0h48v48H0z"></path>
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents font-sans uppercase tracking-wider text-xs">
                        {isLoggingIn ? 'Iniciando sesión...' : 'Conectar con Google Drive y Docs'}
                      </span>
                    </div>
                  </button>
                  <p className="text-[10px] text-[#888888] font-sans uppercase tracking-widest mt-4">
                    Tus credenciales y datos se gestionan de forma segura mediante los servicios autorizados de Google.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        ) : (
          /* 2. AUTHENTICATED WORKSPACE */
          <div className="space-y-8">
            
            {/* DRIVE FOLDER STATUS CHECK */}
            {isCheckingFolder ? (
              <div className="bg-[#F9F7F2] border border-[#E5E5E5] p-10 text-center flex flex-col items-center justify-center space-y-4">
                <Loader2 className="w-8 h-8 text-[#121212] animate-spin" />
                <p className="text-xs font-sans uppercase tracking-[0.2em] text-[#888888]">Iniciando Sincronización</p>
                <p className="text-sm font-serif text-[#121212]">Buscando tu directorio académico 'Investigación AI' en Google Drive...</p>
              </div>
            ) : folderId === null ? (
              /* IF FOLDER 'Investigación AI' NOT FOUND */
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white border border-[#E5E5E5] p-10 text-center max-w-xl mx-auto"
              >
                <div className="inline-flex p-3 border border-[#121212] text-[#121212] mb-6">
                  <Folder className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-display font-light italic text-[#121212] mb-3">No se encontró la carpeta 'Investigación AI'</h3>
                <p className="text-[#121212]/80 font-serif text-sm mb-8 leading-relaxed">
                  Para poder analizar tus documentos y registrar tus informes de diagnóstico, crearemos un directorio dedicado titulado <strong className="text-[#121212]">"Investigación AI"</strong> en la raíz de tu Google Drive.
                </p>
                <button
                  onClick={handleCreateFolder}
                  className="inline-flex items-center justify-center px-6 py-3 bg-[#121212] hover:bg-[#333] text-[#FDFCFB] font-sans text-xs uppercase tracking-widest transition-colors cursor-pointer"
                >
                  Crear Carpeta "Investigación AI"
                  <ArrowRight className="w-4 h-4 ml-2" />
                </button>
              </motion.div>
            ) : (
              /* FOLDER FOUND - ACTIVE WORKSPACE LAYOUT */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                
                {/* LEFT SIDE PANEL: DRIVE EXPLORER & UPLOADER */}
                <section className="lg:col-span-4 space-y-6">
                  
                  {/* FOLDER INFO CARD */}
                  <div className="bg-[#F9F7F2] border border-[#E5E5E5] p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-3 truncate">
                        <div className="p-2 border border-[#121212] text-[#121212] bg-white">
                          <Folder className="w-4 h-4" />
                        </div>
                        <div className="truncate">
                          <h4 className="text-[10px] font-sans uppercase tracking-[0.2em] text-[#888888]">Carpeta de Trabajo</h4>
                          <p className="text-sm font-sans font-bold text-[#121212] truncate">/ Google Drive / Investigación AI</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => token && loadFolderFiles(token, folderId)}
                        disabled={isLoadingFiles}
                        className="p-1.5 border border-[#E5E5E5] hover:border-[#121212] bg-white hover:bg-[#F9F7F2] text-[#121212] transition-colors"
                        title="Actualizar archivos"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#888888] font-serif leading-normal">
                      Los archivos que subas o guardes se sincronizarán directamente con esta carpeta en Google Drive.
                    </p>
                  </div>

                  {/* LOCAL FILE UPLOAD CARD */}
                  <div className="bg-white border border-[#E5E5E5] p-6 space-y-4">
                    <h3 className="text-[10px] font-sans uppercase tracking-[0.2em] text-[#121212] font-bold flex items-center space-x-2">
                      <UploadCloud className="w-4 h-4 text-[#888888]" />
                      <span>Subir manuscrito</span>
                    </h3>
                    
                    <div 
                      onClick={handleTriggerUpload}
                      className={`border border-dashed border-[#E5E5E5] p-5 text-center cursor-pointer hover:border-[#121212] hover:bg-[#F9F7F2] transition-all ${isUploading ? 'opacity-60 pointer-events-none' : ''}`}
                    >
                      <input 
                        type="file" 
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        className="hidden" 
                        accept=".docx,.doc,.pdf,.txt,.rtf"
                      />
                      <UploadCloud className="w-8 h-8 text-[#888888] mx-auto mb-2" />
                      <p className="text-xs font-sans font-bold text-[#121212] uppercase tracking-wider">Arrastra o selecciona un archivo</p>
                      <p className="text-[10px] text-[#888888] mt-1 font-serif italic">Soporta .docx, .doc, .pdf, .txt, .rtf</p>
                    </div>

                    {uploadStatus && (
                      <div className="p-3 bg-[#F9F7F2] border border-[#E5E5E5] flex items-center space-x-2 text-xs font-sans text-[#121212]">
                        <Loader2 className="w-3.5 h-3.5 text-[#121212] animate-spin shrink-0" />
                        <span className="truncate">{uploadStatus}</span>
                      </div>
                    )}
                  </div>

                  {/* DRIVE FILES LIST CARD */}
                  <div className="bg-white border border-[#E5E5E5] overflow-hidden flex flex-col max-h-[480px]">
                    <div className="p-4 border-b border-[#E5E5E5] bg-[#F9F7F2] flex items-center justify-between">
                      <h3 className="text-[10px] font-sans uppercase tracking-[0.2em] text-[#121212] font-bold">
                        Documentos ({files.length})
                      </h3>
                    </div>

                    <div className="divide-y divide-[#E5E5E5] overflow-y-auto flex-1">
                      {isLoadingFiles ? (
                        <div className="p-10 text-center flex flex-col items-center justify-center space-y-2">
                          <Loader2 className="w-5 h-5 text-[#121212] animate-spin" />
                          <p className="text-xs font-sans text-[#888888] uppercase tracking-wider">Leyendo Drive...</p>
                        </div>
                      ) : files.length === 0 ? (
                        <div className="p-8 text-center bg-[#FBFBFA]">
                          <p className="text-xs text-[#888888] font-serif leading-relaxed">
                            No hay archivos de tesis o manuscritos válidos (.docx, .pdf, .txt, .rtf) en la carpeta 'Investigación AI'.
                          </p>
                          <button 
                            onClick={handleTriggerUpload}
                            className="mt-4 inline-flex items-center text-xs font-sans uppercase tracking-wider font-bold text-[#121212] hover:underline"
                          >
                            Subir mi primer manuscrito
                            <ChevronRight className="w-3.5 h-3.5 ml-1" />
                          </button>
                        </div>
                      ) : (
                        files.map((file) => {
                          const isSelected = selectedFile?.id === file.id;
                          return (
                            <button
                              key={file.id}
                              onClick={() => {
                                if (isAnalyzing) return;
                                setSelectedFile(file);
                                setAnalysisResult(null);
                                setSavedDocLink(null);
                              }}
                              disabled={isAnalyzing}
                              className={`w-full text-left p-4 flex items-start space-x-3 transition-colors ${
                                isSelected ? 'bg-[#F9F7F2] border-l-2 border-[#121212]' : 'hover:bg-[#FDFCFB]'
                              } ${isAnalyzing ? 'opacity-60 cursor-not-allowed' : ''}`}
                            >
                              <div className={`p-1.5 border border-[#E5E5E5] shrink-0 bg-white ${
                                isSelected ? 'border-[#121212]' : ''
                              }`}>
                                <FileText className={`w-4 h-4 ${
                                  file.mimeType === 'application/pdf' ? 'text-rose-600' :
                                  file.mimeType === 'application/vnd.google-apps.document' ? 'text-blue-600' : 'text-[#888888]'
                                }`} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={`text-xs truncate ${isSelected ? 'font-bold text-[#121212]' : 'font-medium text-[#121212]/80'} font-sans`} title={file.name}>
                                  {file.name}
                                </p>
                                <div className="flex items-center space-x-2 mt-1.5 text-[9px] text-[#888888] font-sans uppercase tracking-wider">
                                  <span>{formatBytes(file.size)}</span>
                                  <span>•</span>
                                  <span>{new Date(file.createdTime).toLocaleDateString()}</span>
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </section>

                {/* RIGHT SIDE PANEL: DIAGNOSTIC CENTER & DASHBOARD */}
                <section className="lg:col-span-8 space-y-6">
                  
                  {/* IF NO FILE SELECTED */}
                  {!selectedFile ? (
                    <div className="bg-white border border-[#E5E5E5] p-12 text-center h-[500px] flex flex-col items-center justify-center">
                      <div className="w-16 h-16 border border-[#E5E5E5] text-[#888888] flex items-center justify-center mb-6 bg-[#FBFBFA]">
                        <FileText className="w-8 h-8" />
                      </div>
                      <h3 className="text-2xl font-display font-light italic text-[#121212] mb-3">Comienza tu Diagnóstico</h3>
                      <p className="text-[#888888] text-sm max-w-md mx-auto leading-relaxed font-serif">
                        Selecciona un manuscrito de la lista de Google Drive a la izquierda, o sube uno nuevo directamente para iniciar la evaluación crítica y la auditoría metodológica APA.
                      </p>
                    </div>
                  ) : (
                    /* FILE SELECTED CONTAINER */
                    <div className="space-y-6">
                      
                      {/* FILE INFORMATION HEADER */}
                      <div className="bg-white border border-[#E5E5E5] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-start space-x-4 min-w-0">
                          <div className={`p-3 border border-[#E5E5E5] bg-[#F9F7F2] text-[#121212]`}>
                            <FileText className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-lg font-display font-bold text-[#121212] truncate" title={selectedFile.name}>
                              {selectedFile.name}
                            </h3>
                            <p className="text-[10px] text-[#888888] font-sans uppercase tracking-[0.1em] mt-1.5">
                              ID: {selectedFile.id.substring(0, 12)}... • {formatBytes(selectedFile.size)} • Sincronizado
                            </p>
                          </div>
                        </div>

                        {!isAnalyzing && !analysisResult && (
                          <button
                            onClick={handleStartAnalysis}
                            className="bg-[#121212] hover:bg-[#333333] text-white font-sans text-xs uppercase tracking-widest px-6 py-3.5 transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 mr-2 inline-block" />
                            Analizar Manuscrito
                          </button>
                        )}
                      </div>

                      {/* LOADING STEPS CONTAINER */}
                      {isAnalyzing && (
                        <div className="bg-[#F9F7F2] border border-[#E5E5E5] p-8 space-y-6">
                          <div className="text-center max-w-md mx-auto mb-6">
                            <Loader2 className="w-8 h-8 text-[#121212] animate-spin mx-auto mb-3" />
                            <h4 className="text-lg font-display font-light italic text-[#121212]">Analizando con Inteligencia Artificial</h4>
                            <p className="text-xs text-[#888888] font-serif mt-1">
                              Nuestro asesor metodológico avanzado está procesando el contenido de tu documento académico en busca de consistencia y normas APA.
                            </p>
                          </div>

                          <div className="max-w-xl mx-auto space-y-3.5 border border-[#E5E5E5] p-6 bg-white">
                            {loadingSteps.map((step) => (
                              <div key={step.id} className="flex items-center justify-between text-xs">
                                <div className="flex items-center space-x-3">
                                  {step.status === 'success' && <CheckCircle className="w-4 h-4 text-[#121212] shrink-0" />}
                                  {step.status === 'loading' && <Loader2 className="w-4 h-4 text-[#121212] animate-spin shrink-0" />}
                                  {step.status === 'idle' && <div className="w-4 h-4 rounded-none border border-[#E5E5E5] shrink-0" />}
                                  {step.status === 'error' && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                                  
                                  <span className={`font-sans font-medium ${
                                    step.status === 'success' ? 'text-[#888888] line-through' :
                                    step.status === 'loading' ? 'text-[#121212] font-semibold' : 'text-[#888888]'
                                  }`}>
                                    {step.label}
                                  </span>
                                </div>
                                <span className="font-sans text-[9px] uppercase tracking-wider">
                                  {step.status === 'success' && <span className="text-emerald-700 font-bold">Listo</span>}
                                  {step.status === 'loading' && <span className="text-[#121212] font-bold animate-pulse">Procesando</span>}
                                  {step.status === 'idle' && <span className="text-[#888888]">En espera</span>}
                                  {step.status === 'error' && <span className="text-rose-600 font-bold">Error</span>}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* DIAGNOSTIC RESULTS BOARD */}
                      {analysisResult && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-8"
                        >
                          {/* TABBED NAVIGATION */}
                          <div className="bg-[#F9F7F2] border border-[#E5E5E5] p-1 flex flex-col sm:flex-row space-y-1 sm:space-y-0 sm:space-x-1">
                            <button
                              onClick={() => setActiveTab('summary')}
                              className={`flex-1 py-3 px-3 text-center text-xs font-sans font-bold uppercase tracking-wider transition-all ${
                                activeTab === 'summary' ? 'bg-[#121212] text-white' : 'text-[#888888] hover:text-[#121212] hover:bg-white/50'
                              }`}
                            >
                              Resumen y Acciones
                            </button>
                            <button
                              onClick={() => setActiveTab('alignment')}
                              className={`flex-1 py-3 px-3 text-center text-xs font-sans font-bold uppercase tracking-wider transition-all ${
                                activeTab === 'alignment' ? 'bg-[#121212] text-white' : 'text-[#888888] hover:text-[#121212] hover:bg-white/50'
                              }`}
                            >
                              Consistencia Metodológica
                            </button>
                            <button
                              onClick={() => setActiveTab('apa')}
                              className={`flex-1 py-3 px-3 text-center text-xs font-sans font-bold uppercase tracking-wider transition-all ${
                                activeTab === 'apa' ? 'bg-[#121212] text-white' : 'text-[#888888] hover:text-[#121212] hover:bg-white/50'
                              }`}
                            >
                              Auditoría APA 7
                            </button>
                            <button
                              onClick={() => setActiveTab('preview')}
                              className={`flex-1 py-3 px-3 text-center text-xs font-sans font-bold uppercase tracking-wider transition-all ${
                                activeTab === 'preview' ? 'bg-[#121212] text-white' : 'text-[#888888] hover:text-[#121212] hover:bg-white/50'
                              }`}
                            >
                              Vista Previa Informe
                            </button>
                          </div>

                          {/* TAB CONTENT: 1. SUMMARY */}
                          {activeTab === 'summary' && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              {/* DIAGNOSTIC SCORE GAUGE */}
                              <div className="bg-white border border-[#E5E5E5] p-6 flex flex-col items-center justify-center text-center space-y-4">
                                <h4 className="text-[10px] font-sans uppercase tracking-[0.15em] text-[#888888] font-bold">Consistencia Científica</h4>
                                <div className="relative flex items-center justify-center">
                                  <svg className="w-28 h-28 transform -rotate-90">
                                    <circle cx="56" cy="56" r="48" fill="transparent" stroke="#E5E5E5" strokeWidth="6" />
                                    <circle 
                                      cx="56" cy="56" r="48" fill="transparent" 
                                      stroke="#121212" 
                                      strokeWidth="6" 
                                      strokeDasharray={2 * Math.PI * 48}
                                      strokeDashoffset={2 * Math.PI * 48 * (1 - analysisResult.methodologicalAlignment.overallAlignmentScore / 100)}
                                      strokeLinecap="square"
                                    />
                                  </svg>
                                  <span className="absolute text-2xl font-sans font-bold text-[#121212]">
                                    {analysisResult.methodologicalAlignment.overallAlignmentScore}%
                                  </span>
                                </div>
                                <div className="text-center">
                                  <span className={`inline-flex items-center px-3 py-1 border text-[9px] font-sans uppercase tracking-widest ${
                                    analysisResult.methodologicalAlignment.overallAlignmentScore >= 80 ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50' :
                                    analysisResult.methodologicalAlignment.overallAlignmentScore >= 60 ? 'border-amber-500 text-amber-800 bg-amber-50/50' : 'border-rose-600 text-rose-800 bg-rose-50/50'
                                  }`}>
                                    {analysisResult.methodologicalAlignment.overallAlignmentScore >= 80 ? 'Excelente alineación' :
                                     analysisResult.methodologicalAlignment.overallAlignmentScore >= 60 ? 'Alineación aceptable' : 'Deficiencias de alineación'}
                                  </span>
                                </div>
                              </div>

                              <div className="bg-white border border-[#E5E5E5] p-6 flex flex-col items-center justify-center text-center space-y-4">
                                <h4 className="text-[10px] font-sans uppercase tracking-[0.15em] text-[#888888] font-bold">Cumplimiento APA 7ma</h4>
                                <div className="relative flex items-center justify-center">
                                  <svg className="w-28 h-28 transform -rotate-90">
                                    <circle cx="56" cy="56" r="48" fill="transparent" stroke="#E5E5E5" strokeWidth="6" />
                                    <circle 
                                      cx="56" cy="56" r="48" fill="transparent" 
                                      stroke="#121212" 
                                      strokeWidth="6" 
                                      strokeDasharray={2 * Math.PI * 48}
                                      strokeDashoffset={2 * Math.PI * 48 * (1 - analysisResult.apaVerification.overallApaScore / 100)}
                                      strokeLinecap="square"
                                    />
                                  </svg>
                                  <span className="absolute text-2xl font-sans font-bold text-[#121212]">
                                    {analysisResult.apaVerification.overallApaScore}%
                                  </span>
                                </div>
                                <div className="text-center">
                                  <span className={`inline-flex items-center px-3 py-1 border text-[9px] font-sans uppercase tracking-widest ${
                                    analysisResult.apaVerification.overallApaScore >= 80 ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50' :
                                    analysisResult.apaVerification.overallApaScore >= 60 ? 'border-amber-500 text-amber-800 bg-amber-50/50' : 'border-rose-600 text-rose-800 bg-rose-50/50'
                                  }`}>
                                    {analysisResult.apaVerification.overallApaScore >= 80 ? 'Cumple con honores' :
                                     analysisResult.apaVerification.overallApaScore >= 60 ? 'Cumple con observaciones' : 'Requiere adaptaciones críticas'}
                                  </span>
                                </div>
                              </div>

                              {/* SAVE & DOWNLOAD ACTIONS */}
                              <div className="bg-white border border-[#E5E5E5] p-6 flex flex-col justify-between text-left space-y-5 md:col-span-1">
                                <div>
                                  <h4 className="text-[10px] font-sans uppercase tracking-[0.15em] text-[#888888] font-bold mb-2">Exportar y Guardar</h4>
                                  <p className="text-xs text-[#888888] leading-relaxed font-serif">
                                    Descarga el diagnóstico científico en formato Word o PDF a tu dispositivo, o guárdalo directamente en tu carpeta de Google Drive.
                                  </p>
                                </div>

                                <div className="space-y-4">
                                  {/* LOCAL DOWNLOADS */}
                                  <div className="space-y-2">
                                    <span className="text-[9px] font-sans font-bold uppercase tracking-widest text-[#888888] block">Descarga Local</span>
                                    <div className="grid grid-cols-2 gap-2">
                                      <button
                                        onClick={handleDownloadLocalDocx}
                                        className="bg-white hover:bg-[#F9F7F2] text-[#121212] border border-[#E5E5E5] font-sans font-bold text-[10px] uppercase tracking-wider py-2.5 px-2 flex items-center justify-center transition-colors cursor-pointer"
                                        title="Descargar archivo compatible con Microsoft Word"
                                      >
                                        <FileDown className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                                        Word (.doc)
                                      </button>
                                      <button
                                        onClick={handleDownloadLocalPdf}
                                        className="bg-white hover:bg-[#F9F7F2] text-[#121212] border border-[#E5E5E5] font-sans font-bold text-[10px] uppercase tracking-wider py-2.5 px-2 flex items-center justify-center transition-colors cursor-pointer"
                                        title="Descargar informe como documento PDF"
                                      >
                                        <Download className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                                        PDF (.pdf)
                                      </button>
                                    </div>
                                  </div>

                                  {/* DRIVE UPLOADS */}
                                  <div className="space-y-2 pt-2 border-t border-[#E5E5E5]">
                                    <span className="text-[9px] font-sans font-bold uppercase tracking-widest text-[#888888] block">Guardar en Google Drive</span>
                                    
                                    {/* Google Docs */}
                                    <div className="space-y-1">
                                      <button
                                        onClick={handleSaveDiagnosticToDrive}
                                        disabled={isSavingDoc}
                                        className="w-full bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-xs uppercase tracking-wider py-2 px-3 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        {isSavingDoc ? (
                                          <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />
                                            Guardando Google Doc...
                                          </>
                                        ) : (
                                          <>
                                            <FileCheck className="w-3.5 h-3.5 mr-2" />
                                            Guardar Google Doc
                                          </>
                                        )}
                                      </button>
                                      {savedDocLink && (
                                        <a
                                          href={savedDocLink}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[9px] font-sans font-bold uppercase text-emerald-800 hover:text-emerald-950 flex items-center justify-center py-1 bg-emerald-50 border border-emerald-100/50"
                                        >
                                          Abrir Google Doc en Drive <ExternalLink className="w-2.5 h-2.5 ml-1" />
                                        </a>
                                      )}
                                    </div>

                                    {/* Word to Drive */}
                                    <div className="space-y-1">
                                      <button
                                        onClick={handleSaveDocxToDrive}
                                        disabled={isSavingDocxDrive}
                                        className="w-full bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-xs uppercase tracking-wider py-2 px-3 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        {isSavingDocxDrive ? (
                                          <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />
                                            Guardando Word (.doc)...
                                          </>
                                        ) : (
                                          <>
                                            <FileDown className="w-3.5 h-3.5 mr-2" />
                                            Guardar Word (.doc)
                                          </>
                                        )}
                                      </button>
                                      {savedDocxDriveLink && (
                                        <a
                                          href={savedDocxDriveLink}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[9px] font-sans font-bold uppercase text-emerald-800 hover:text-emerald-950 flex items-center justify-center py-1 bg-emerald-50 border border-emerald-100/50"
                                        >
                                          Abrir Word en Drive <ExternalLink className="w-2.5 h-2.5 ml-1" />
                                        </a>
                                      )}
                                    </div>

                                    {/* PDF to Drive */}
                                    <div className="space-y-1">
                                      <button
                                        onClick={handleSavePdfToDrive}
                                        disabled={isSavingPdfDrive}
                                        className="w-full bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-xs uppercase tracking-wider py-2 px-3 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        {isSavingPdfDrive ? (
                                          <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />
                                            Guardando PDF (.pdf)...
                                          </>
                                        ) : (
                                          <>
                                            <Download className="w-3.5 h-3.5 mr-2" />
                                            Guardar PDF (.pdf)
                                          </>
                                        )}
                                      </button>
                                      {savedPdfDriveLink && (
                                        <a
                                          href={savedPdfDriveLink}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[9px] font-sans font-bold uppercase text-emerald-800 hover:text-emerald-950 flex items-center justify-center py-1 bg-emerald-50 border border-emerald-100/50"
                                        >
                                          Abrir PDF en Drive <ExternalLink className="w-2.5 h-2.5 ml-1" />
                                        </a>
                                      )}
                                    </div>

                                  </div>
                                </div>
                              </div>

                              {/* EXECUTIVE SUMMARY */}
                              <div className="bg-white border border-[#E5E5E5] p-6 md:col-span-3 space-y-4">
                                <h3 className="text-xl font-display font-bold text-[#121212] flex items-center space-x-2">
                                  <Award className="w-5 h-5 text-[#121212]" />
                                  <span>Diagnóstico General de la Investigación</span>
                                </h3>
                                <div className="text-xs text-[#121212]/80 space-y-3 leading-relaxed bg-[#F9F7F2] p-5 border border-[#E5E5E5] font-serif">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E5E5] pb-3 mb-2">
                                    <div>
                                      <span className="font-sans font-bold text-[10px] uppercase tracking-wider text-[#888888] block">Título analizado</span>
                                      <span className="text-[#121212] font-semibold text-xs font-sans block mt-0.5">{analysisResult.title}</span>
                                    </div>
                                    <div>
                                      <span className="font-sans font-bold text-[10px] uppercase tracking-wider text-[#888888] block">Autor(es)</span>
                                      <span className="text-[#121212] font-semibold text-xs font-sans block mt-0.5">{analysisResult.author}</span>
                                    </div>
                                  </div>
                                  <p className="leading-relaxed mt-2">{analysisResult.generalDiagnostics}</p>
                                </div>
                                <div className="flex items-start space-x-3.5 text-xs text-[#121212] bg-[#F9F7F2] p-4 border border-[#E5E5E5]">
                                  <Sparkles className="w-4 h-4 text-[#121212] shrink-0 mt-0.5" />
                                  <p className="text-[11px] leading-relaxed font-serif">
                                    <strong className="font-sans font-bold text-[10px] uppercase tracking-wider text-[#121212]">Comentario del Asesor:</strong> {analysisResult.methodologicalAlignment.overallAlignmentFeedback}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* TAB CONTENT: 2. ALIGNMENT DETAILS */}
                          {activeTab === 'alignment' && (
                            <div className="space-y-6">
                              <div className="bg-white border border-[#E5E5E5] p-6 space-y-4">
                                <h3 className="text-xl font-display font-bold text-[#121212] flex items-center justify-between">
                                  <span>Matriz de Alineación Metodológica</span>
                                  <span className="font-sans text-xs uppercase tracking-wider text-[#888888]">Puntaje: {analysisResult.methodologicalAlignment.overallAlignmentScore}/100</span>
                                </h3>
                                <p className="text-xs text-[#888888] font-serif leading-relaxed">
                                  A continuación se presentan los componentes extraídos de tu manuscrito científico, su análisis de consistencia y su respectivo diagnóstico.
                                </p>
                              </div>

                              {/* PILARS GRIDS */}
                              <div className="space-y-6">
                                {/* PILLAR 1: PROBLEMA */}
                                <div className="bg-white border border-[#E5E5E5] overflow-hidden">
                                  <div className="p-4 bg-[#F9F7F2] border-b border-[#E5E5E5] flex items-center justify-between">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      1. Problema de Investigación
                                    </h4>
                                    <div className={`inline-flex items-center px-2 py-0.5 border text-[9px] font-sans uppercase tracking-widest ${getStatusClass(analysisResult.methodologicalAlignment.problem.status)}`}>
                                      <span className="ml-1">{getStatusLabel(analysisResult.methodologicalAlignment.problem.status)}</span>
                                    </div>
                                  </div>
                                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Contenido Extraído</h5>
                                      <div className="text-xs bg-[#FBFBFA] p-4 border border-[#E5E5E5] text-[#121212]/90 font-serif italic leading-relaxed">
                                        "{analysisResult.methodologicalAlignment.problem.extracted}"
                                      </div>
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Comentario de consistencia</h5>
                                      <p className="text-xs text-[#121212]/80 font-serif leading-relaxed pt-1">
                                        {analysisResult.methodologicalAlignment.problem.feedback}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {/* PILLAR 2: PREGUNTAS */}
                                <div className="bg-white border border-[#E5E5E5] overflow-hidden">
                                  <div className="p-4 bg-[#F9F7F2] border-b border-[#E5E5E5] flex items-center justify-between">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      2. Preguntas de Investigación
                                    </h4>
                                    <div className={`inline-flex items-center px-2 py-0.5 border text-[9px] font-sans uppercase tracking-widest ${getStatusClass(analysisResult.methodologicalAlignment.questions.status)}`}>
                                      <span className="ml-1">{getStatusLabel(analysisResult.methodologicalAlignment.questions.status)}</span>
                                    </div>
                                  </div>
                                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Contenido Extraído</h5>
                                      <div className="text-xs bg-[#FBFBFA] p-4 border border-[#E5E5E5] text-[#121212]/90 font-serif italic leading-relaxed">
                                        "{analysisResult.methodologicalAlignment.questions.extracted}"
                                      </div>
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Comentario de consistencia</h5>
                                      <p className="text-xs text-[#121212]/80 font-serif leading-relaxed pt-1">
                                        {analysisResult.methodologicalAlignment.questions.feedback}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {/* PILLAR 3: OBJETIVOS */}
                                <div className="bg-white border border-[#E5E5E5] overflow-hidden">
                                  <div className="p-4 bg-[#F9F7F2] border-b border-[#E5E5E5] flex items-center justify-between">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      3. Objetivos (General y Específicos)
                                    </h4>
                                    <div className={`inline-flex items-center px-2 py-0.5 border text-[9px] font-sans uppercase tracking-widest ${getStatusClass(analysisResult.methodologicalAlignment.objectives.status)}`}>
                                      <span className="ml-1">{getStatusLabel(analysisResult.methodologicalAlignment.objectives.status)}</span>
                                    </div>
                                  </div>
                                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Contenido Extraído</h5>
                                      <div className="text-xs bg-[#FBFBFA] p-4 border border-[#E5E5E5] text-[#121212]/90 font-serif italic leading-relaxed">
                                        "{analysisResult.methodologicalAlignment.objectives.extracted}"
                                      </div>
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Comentario de consistencia</h5>
                                      <p className="text-xs text-[#121212]/80 font-serif leading-relaxed pt-1">
                                        {analysisResult.methodologicalAlignment.objectives.feedback}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {/* PILLAR 4: HIPÓTESIS */}
                                <div className="bg-white border border-[#E5E5E5] overflow-hidden">
                                  <div className="p-4 bg-[#F9F7F2] border-b border-[#E5E5E5] flex items-center justify-between">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      4. Hipótesis Científicas
                                    </h4>
                                    <div className={`inline-flex items-center px-2 py-0.5 border text-[9px] font-sans uppercase tracking-widest ${getStatusClass(analysisResult.methodologicalAlignment.hypotheses.status)}`}>
                                      <span className="ml-1">{getStatusLabel(analysisResult.methodologicalAlignment.hypotheses.status)}</span>
                                    </div>
                                  </div>
                                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Contenido Extraído</h5>
                                      <div className="text-xs bg-[#FBFBFA] p-4 border border-[#E5E5E5] text-[#121212]/90 font-serif italic leading-relaxed">
                                        "{analysisResult.methodologicalAlignment.hypotheses.extracted}"
                                      </div>
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Comentario de consistencia</h5>
                                      <p className="text-xs text-[#121212]/80 font-serif leading-relaxed pt-1">
                                        {analysisResult.methodologicalAlignment.hypotheses.feedback}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {/* PILLAR 5: METODOLOGÍA */}
                                <div className="bg-white border border-[#E5E5E5] overflow-hidden">
                                  <div className="p-4 bg-[#F9F7F2] border-b border-[#E5E5E5] flex items-center justify-between">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      5. Marco Metodológico e Instrumentos
                                    </h4>
                                    <div className={`inline-flex items-center px-2 py-0.5 border text-[9px] font-sans uppercase tracking-widest ${getStatusClass(analysisResult.methodologicalAlignment.methodology.status)}`}>
                                      <span className="ml-1">{getStatusLabel(analysisResult.methodologicalAlignment.methodology.status)}</span>
                                    </div>
                                  </div>
                                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Contenido Extraído</h5>
                                      <div className="text-xs bg-[#FBFBFA] p-4 border border-[#E5E5E5] text-[#121212]/90 font-serif italic leading-relaxed">
                                        "{analysisResult.methodologicalAlignment.methodology.extracted}"
                                      </div>
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2">Comentario de consistencia</h5>
                                      <p className="text-xs text-[#121212]/80 font-serif leading-relaxed pt-1">
                                        {analysisResult.methodologicalAlignment.methodology.feedback}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* TAB CONTENT: 3. APA AUDIT */}
                          {activeTab === 'apa' && (
                            <div className="space-y-6">
                              <div className="bg-white rounded-2xl border border-slate-100 p-6 space-y-4">
                                <h3 className="text-xl font-display font-bold text-[#121212] flex items-center justify-between">
                                  <span>Auditoría de Cumplimiento APA 7ma Edición</span>
                                  <span className="font-sans text-xs uppercase tracking-wider text-[#888888]">Puntaje APA Global: {analysisResult.apaVerification.overallApaScore}/100</span>
                                </h3>
                                <p className="text-xs text-[#888888] font-serif leading-relaxed">
                                  Se han analizado las citas en el cuerpo del texto, la estructuración de las referencias bibliográficas al final y el formato/estructura general del manuscrito según los lineamientos oficiales de APA 7.
                                </p>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                {/* CITATIONS */}
                                <div className="bg-white border border-[#E5E5E5] p-6 space-y-4">
                                  <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      Citas en Texto
                                    </h4>
                                    <span className="text-xs font-sans font-bold px-2.5 py-0.5 border border-[#E5E5E5] bg-[#F9F7F2] text-[#121212]">
                                      {analysisResult.apaVerification.citations.score}/100
                                    </span>
                                  </div>
                                  <div>
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2.5">Hallazgos principales</h5>
                                    <ul className="text-xs text-[#121212]/80 space-y-2.5 list-disc pl-4 leading-relaxed font-serif">
                                      {analysisResult.apaVerification.citations.findings.map((finding, idx) => (
                                        <li key={idx}>{finding}</li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div className="pt-3 border-t border-[#E5E5E5]">
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-1.5">Recomendación</h5>
                                    <p className="text-[11px] text-[#121212]/80 font-serif leading-relaxed">
                                      {analysisResult.apaVerification.citations.recommendations}
                                    </p>
                                  </div>
                                </div>

                                {/* REFERENCES LIST */}
                                <div className="bg-white border border-[#E5E5E5] p-6 space-y-4">
                                  <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      Lista de Referencias
                                    </h4>
                                    <span className="text-xs font-sans font-bold px-2.5 py-0.5 border border-[#E5E5E5] bg-[#F9F7F2] text-[#121212]">
                                      {analysisResult.apaVerification.references.score}/100
                                    </span>
                                  </div>
                                  <div>
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2.5">Hallazgos principales</h5>
                                    <ul className="text-xs text-[#121212]/80 space-y-2.5 list-disc pl-4 leading-relaxed font-serif">
                                      {analysisResult.apaVerification.references.findings.map((finding, idx) => (
                                        <li key={idx}>{finding}</li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div className="pt-3 border-t border-[#E5E5E5]">
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-1.5">Recomendación</h5>
                                    <p className="text-[11px] text-[#121212]/80 font-serif leading-relaxed">
                                      {analysisResult.apaVerification.references.recommendations}
                                    </p>
                                  </div>
                                </div>

                                {/* STRUCTURE */}
                                <div className="bg-white border border-[#E5E5E5] p-6 space-y-4">
                                  <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
                                    <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#121212]">
                                      Estructura y Formato
                                    </h4>
                                    <span className="text-xs font-sans font-bold px-2.5 py-0.5 border border-[#E5E5E5] bg-[#F9F7F2] text-[#121212]">
                                      {analysisResult.apaVerification.structureAndFormat.score}/100
                                    </span>
                                  </div>
                                  <div>
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-2.5">Hallazgos principales</h5>
                                    <ul className="text-xs text-[#121212]/80 space-y-2.5 list-disc pl-4 leading-relaxed font-serif">
                                      {analysisResult.apaVerification.structureAndFormat.findings.map((finding, idx) => (
                                        <li key={idx}>{finding}</li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div className="pt-3 border-t border-[#E5E5E5]">
                                    <h5 className="text-[10px] font-bold text-[#888888] font-sans uppercase tracking-widest mb-1.5">Recomendación</h5>
                                    <p className="text-[11px] text-[#121212]/80 font-serif leading-relaxed">
                                      {analysisResult.apaVerification.structureAndFormat.recommendations}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="p-5 bg-[#F9F7F2] border border-[#E5E5E5] text-[#121212] text-xs flex items-start space-x-3.5">
                                <Sparkles className="w-5 h-5 shrink-0 text-[#121212] mt-0.5" />
                                <div className="leading-relaxed">
                                  <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-[#121212] block mb-1">Dictamen de Estilo APA</span>
                                  <p className="text-[#121212]/85 font-serif">{analysisResult.apaVerification.overallApaFeedback}</p>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* TAB CONTENT: 4. HTML REPORT PREVIEW */}
                          {activeTab === 'preview' && (
                            <div className="space-y-4">
                              <div className="bg-white border border-[#E5E5E5] p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                                <div>
                                  <h3 className="text-xl font-display font-bold text-[#121212]">Vista Previa del Informe de Diagnóstico</h3>
                                  <p className="text-xs text-[#888888] font-serif mt-1">
                                    Este es el informe estilizado que se guardará en tu Google Drive o podrás descargar localmente.
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {/* Local actions */}
                                  <button
                                    onClick={handleDownloadLocalDocx}
                                    className="bg-white hover:bg-[#F9F7F2] text-[#121212] border border-[#E5E5E5] font-sans font-bold text-[10px] uppercase tracking-wider py-2 px-3 flex items-center transition-colors cursor-pointer"
                                    title="Descargar localmente como Word compatible"
                                  >
                                    <FileDown className="w-3.5 h-3.5 mr-1" />
                                    Descargar Word
                                  </button>
                                  <button
                                    onClick={handleDownloadLocalPdf}
                                    className="bg-white hover:bg-[#F9F7F2] text-[#121212] border border-[#E5E5E5] font-sans font-bold text-[10px] uppercase tracking-wider py-2 px-3 flex items-center transition-colors cursor-pointer"
                                    title="Descargar localmente como PDF"
                                  >
                                    <Download className="w-3.5 h-3.5 mr-1" />
                                    Descargar PDF
                                  </button>

                                  {/* Google Drive actions */}
                                  <button
                                    onClick={handleSaveDiagnosticToDrive}
                                    disabled={isSavingDoc}
                                    className="bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-[10px] uppercase tracking-wider py-2 px-3 flex items-center transition-colors cursor-pointer"
                                  >
                                    {isSavingDoc ? (
                                      <Loader2 className="w-3 h-3 animate-spin mr-1" />
                                    ) : (
                                      <FileCheck className="w-3 h-3 mr-1" />
                                    )}
                                    {isSavingDoc ? 'Guardando Docs...' : 'Guardar Google Doc'}
                                  </button>
                                  <button
                                    onClick={handleSaveDocxToDrive}
                                    disabled={isSavingDocxDrive}
                                    className="bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-[10px] uppercase tracking-wider py-2 px-3 flex items-center transition-colors cursor-pointer"
                                  >
                                    {isSavingDocxDrive ? (
                                      <Loader2 className="w-3 h-3 animate-spin mr-1" />
                                    ) : (
                                      <FileDown className="w-3 h-3 mr-1" />
                                    )}
                                    {isSavingDocxDrive ? 'Guardando Word...' : 'Guardar Word en Drive'}
                                  </button>
                                  <button
                                    onClick={handleSavePdfToDrive}
                                    disabled={isSavingPdfDrive}
                                    className="bg-[#121212] hover:bg-[#333333] disabled:bg-[#CCCCCC] text-white font-sans font-bold text-[10px] uppercase tracking-wider py-2 px-3 flex items-center transition-colors cursor-pointer"
                                  >
                                    {isSavingPdfDrive ? (
                                      <Loader2 className="w-3 h-3 animate-spin mr-1" />
                                    ) : (
                                      <Download className="w-3 h-3 mr-1" />
                                    )}
                                    {isSavingPdfDrive ? 'Guardando PDF...' : 'Guardar PDF en Drive'}
                                  </button>
                                </div>
                              </div>

                              {/* EMBEDDED PREVIEW CONTAINER */}
                              <div className="bg-white border border-[#E5E5E5] p-6 sm:p-10 max-h-[600px] overflow-y-auto bg-[#F9F7F2]/30">
                                <div 
                                  className="prose prose-slate max-w-none text-xs text-[#121212]/85 leading-relaxed font-serif"
                                  dangerouslySetInnerHTML={{ __html: analysisResult.htmlReport }}
                                />
                              </div>
                            </div>
                          )}

                        </motion.div>
                      )}

                    </div>
                  )}
                </section>

              </div>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-[#FDFCFB] border-t border-[#E5E5E5] mt-24 py-12 text-center text-xs text-[#888888] font-serif">
        <div className="max-w-7xl mx-auto px-4 space-y-2">
          <p>© 2026 Asesor Metodológico AI. Diseñado con rigor académico para investigadores independientes.</p>
          <p className="text-[10px] font-sans uppercase tracking-widest text-[#888888]/80">Compatible con las Normas APA 7ma Edición • Google Workspace API integrado</p>
        </div>
      </footer>
    </div>
  );
}
