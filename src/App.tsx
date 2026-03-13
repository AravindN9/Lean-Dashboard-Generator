import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Upload, 
  LayoutDashboard, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  LogOut, 
  FileSpreadsheet,
  ArrowRight,
  ChevronRight,
  Settings2,
  Star,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Download,
  Image as ImageIcon
} from 'lucide-react';
import Papa from 'papaparse';

const TARGET_SCHEMA = [
  { id: 'InvoiceNo', label: 'Invoice Number', description: 'Unique ID for the transaction' },
  { id: 'StockCode', label: 'Stock Code', description: 'Product identifier' },
  { id: 'Description', label: 'Description', description: 'Product name or details' },
  { id: 'Quantity', label: 'Quantity', description: 'Number of items sold' },
  { id: 'InvoiceDate', label: 'Invoice Date', description: 'Date of purchase' },
  { id: 'UnitPrice', label: 'Unit Price', description: 'Price per single item' },
  { id: 'CustomerID', label: 'Customer ID', description: 'Unique identifier for the buyer' },
  { id: 'Country', label: 'Country', description: 'Customer location' },
];

type ViewState = 'login' | 'upload' | 'mapping' | 'loading' | 'success' | 'nps' | 'profile';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [user, setUser] = useState<{ email: string; name: string; picture: string } | null>(null);
  const [view, setView] = useState<ViewState>('upload');
  const [error, setError] = useState<string | null>(null);
  const [successLink, setSuccessLink] = useState<string | null>(null);
  const [dashboardName, setDashboardName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvData, setCsvData] = useState<any[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [npsScore, setNpsScore] = useState<number | null>(null);
  const [npsComment, setNpsComment] = useState('');
  const [detailedFeedback, setDetailedFeedback] = useState('');
  const [userDashboards, setUserDashboards] = useState<any[]>([]);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [generatedLogo, setGeneratedLogo] = useState<string | null>(null);
  const [isGeneratingLogo, setIsGeneratingLogo] = useState(false);

  useEffect(() => {
    checkAuth();
    fetchTestimonials();
    
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        checkAuth();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const fetchTestimonials = async () => {
    try {
      const res = await fetch('/api/testimonials');
      if (res.ok) {
        const data = await res.json();
        setTestimonials(data);
      }
    } catch (err) {
      console.error('Failed to fetch testimonials', err);
    }
  };

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setIsAuthenticated(true);
        setUser(data.user);
        setView('upload');
      } else {
        setIsAuthenticated(false);
        setView('login');
      }
    } catch {
      setIsAuthenticated(false);
      setView('login');
    }
  };

  const fetchDashboards = async () => {
    try {
      const res = await fetch('/api/dashboards');
      if (res.ok) {
        const data = await res.json();
        setUserDashboards(data);
      }
    } catch (err) {
      console.error('Failed to fetch dashboards', err);
    }
  };

  const handleLogin = async () => {
    try {
      const res = await fetch('/api/auth/url');
      const { url } = await res.json();
      window.open(url, 'google_auth', 'width=600,height=700');
    } catch (err) {
      setError('Failed to initialize login');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setIsAuthenticated(false);
    setUser(null);
    setView('login');
    resetState();
  };

  const generateLogo = async () => {
    setIsGeneratingLogo(true);
    try {
      const res = await fetch('/api/brand/generate-logo', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setGeneratedLogo(data.imageUrl);
      } else {
        setError(data.error || 'Failed to generate logo');
      }
    } catch (err) {
      setError('Failed to generate logo');
    } finally {
      setIsGeneratingLogo(false);
    }
  };

  const downloadLogo = () => {
    if (!generatedLogo) return;
    const link = document.createElement('a');
    link.href = generatedLogo;
    link.download = 'lean-dashboard-logo.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetState = () => {
    setSuccessLink(null);
    setDashboardName('');
    setCsvHeaders([]);
    setCsvData([]);
    setMapping({});
    setNpsScore(null);
    setNpsComment('');
    setDetailedFeedback('');
    setError(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setDashboardName(file.name.replace('.csv', ''));

    Papa.parse(file, {
      dynamicTyping: true,
      complete: (results) => {
        const data = results.data as any[][];
        if (data.length < 2) {
          setError('CSV file is empty or invalid');
          return;
        }

        const headers = data[0];
        setCsvHeaders(headers);
        setCsvData(data.slice(1));

        // Auto-mapping logic
        const initialMapping: Record<string, string> = {};
        TARGET_SCHEMA.forEach(target => {
          const match = headers.find(h => 
            h.toLowerCase().replace(/[^a-z0-9]/g, '') === 
            target.id.toLowerCase().replace(/[^a-z0-9]/g, '')
          );
          if (match) initialMapping[target.id] = match;
        });
        setMapping(initialMapping);
        setView('mapping');
      },
      header: false,
      skipEmptyLines: true
    });
  };

  const [saveWarning, setSaveWarning] = useState(false);

  const handleGenerate = async () => {
    const missing = TARGET_SCHEMA.filter(t => !mapping[t.id]);
    if (missing.length > 0) {
      setError(`Please map all required fields. Missing: ${missing.map(m => m.label).join(', ')}`);
      return;
    }

    setView('loading');
    setError(null);

    try {
      const headerRow = TARGET_SCHEMA.map(t => t.id);
      const mappedData = csvData.map(row => {
        return TARGET_SCHEMA.map(target => {
          const sourceHeader = mapping[target.id];
          const sourceIndex = csvHeaders.indexOf(sourceHeader);
          return row[sourceIndex];
        });
      });

      const finalData = [headerRow, ...mappedData];

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          fileName: dashboardName || 'Retail Dashboard', 
          data: finalData 
        }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to generate');

      setSuccessLink(result.magicLink);
      setSaveWarning(!result.savedToHistory);
      setView('success');
    } catch (err: any) {
      setError(err.message);
      setView('mapping');
    }
  };

  const handleOpenDashboard = () => {
    if (successLink) {
      window.open(successLink, '_blank');
      setTimeout(() => setView('nps'), 1000);
    }
  };

  const submitFeedback = async (type: 'NPS' | 'Detailed') => {
    setIsSubmittingFeedback(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: type === 'NPS' ? npsScore : null,
          comment: type === 'NPS' ? npsComment : detailedFeedback,
          type
        }),
      });
      if (res.ok) {
        alert('Thank you for your feedback!');
        fetchTestimonials();
        if (type === 'NPS') {
          setView('upload');
          resetState();
        } else {
          setDetailedFeedback('');
        }
      }
    } catch (err) {
      console.error('Feedback submission failed', err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-stone-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-stone-900 font-sans selection:bg-stone-200">
      {/* Header */}
      <nav className="max-w-5xl mx-auto px-6 py-8 flex justify-between items-center">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => {
          if (isAuthenticated) {
            setView('upload');
            resetState();
          }
        }}>
          <div className="w-10 h-10 bg-stone-900 rounded-xl flex items-center justify-center text-white">
            <LayoutDashboard size={20} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Lean Dashboard</h1>
        </div>
        
        {isAuthenticated && user && (
          <div className="flex items-center gap-6">
            <button 
              onClick={() => {
                setView('profile');
                fetchDashboards();
              }}
              className="flex items-center gap-2 text-sm font-medium text-stone-500 hover:text-stone-900 transition-colors"
            >
              <img src={user.picture} className="w-6 h-6 rounded-full" alt={user.name} />
              {user.name}
            </button>
            <button 
              onClick={handleLogout}
              className="flex items-center gap-2 text-sm font-medium text-stone-500 hover:text-stone-900 transition-colors"
            >
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        )}
      </nav>

      <main className="max-w-5xl mx-auto px-6 pt-4 pb-24">
        <AnimatePresence mode="wait">
          {view === 'login' && (
            <motion.div 
              key="login"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="text-center space-y-8 py-20"
            >
              <div className="space-y-4">
                <h2 className="text-6xl font-light tracking-tight text-stone-900 leading-tight">
                  Retail insights, <br />
                  <span className="italic serif text-stone-500 font-serif">effortlessly.</span>
                </h2>
                <p className="text-lg text-stone-500 max-w-lg mx-auto leading-relaxed">
                  Upload your retail CSV and get a production-ready Looker Studio dashboard in seconds.
                </p>
              </div>

              <button
                onClick={handleLogin}
                className="inline-flex items-center gap-3 bg-stone-900 text-white px-8 py-4 rounded-full font-medium hover:bg-stone-800 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl shadow-stone-200"
              >
                <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
                Continue with Google
              </button>

              {testimonials.length > 0 && (
                <div className="pt-32 space-y-12">
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-stone-400">What our users say</h3>
                    <div className="h-px bg-stone-200 w-24 mx-auto" />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-left">
                    {testimonials.map((t, i) => (
                      <motion.div 
                        key={i}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="bg-white p-8 rounded-[32px] border border-stone-200/60 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between min-h-[240px]"
                      >
                        <div className="space-y-6">
                          <div className="flex justify-between items-center gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 bg-stone-900 rounded-full flex items-center justify-center font-bold text-white flex-shrink-0">
                                {t.user_name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-stone-900 text-sm truncate">{t.user_name}</p>
                                <p className="text-[10px] text-stone-400 uppercase tracking-widest">Verified User</p>
                              </div>
                            </div>
                            {t.score !== null && (
                              <div className="bg-stone-100 text-stone-900 text-[11px] font-black px-3 py-1.5 rounded-full flex-shrink-0">
                                {t.score}/10
                              </div>
                            )}
                          </div>
                          <p className="text-stone-600 italic leading-relaxed text-sm line-clamp-4">
                            "{t.comment}"
                          </p>
                        </div>
                        <div className="mt-8 pt-6 border-t border-stone-50 flex justify-between items-center">
                          <span className="text-[9px] font-bold text-stone-300 uppercase tracking-[0.2em]">
                            {t.type} Feedback
                          </span>
                          <span className="text-[9px] text-stone-300">
                            {new Date(t.created_at.value || t.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {view === 'upload' && (
            <motion.div 
              key="upload"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[32px] p-12 shadow-sm border border-stone-200/60"
            >
              <div className="space-y-10">
                <div className="space-y-2">
                  <h3 className="text-2xl font-semibold tracking-tight">Step 1: Upload Data</h3>
                  <p className="text-stone-500">Select your retail transaction CSV file.</p>
                </div>

                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="group cursor-pointer border-2 border-dashed border-stone-200 rounded-2xl p-16 flex flex-col items-center justify-center gap-4 hover:border-stone-400 hover:bg-stone-50/50 transition-all"
                >
                  <input 
                    type="file" 
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept=".csv"
                    className="hidden"
                  />
                  <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center text-stone-400 group-hover:scale-110 transition-transform">
                    <Upload size={32} />
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-medium text-stone-900">Click to upload CSV</p>
                    <p className="text-sm text-stone-400 mt-1">Max file size: 50MB</p>
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-start gap-3">
                    <AlertCircle size={20} className="shrink-0 mt-0.5" />
                    <p className="text-sm font-medium">{error}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {view === 'mapping' && (
            <motion.div 
              key="mapping"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-8"
            >
              <div className="bg-white rounded-[32px] p-10 shadow-sm border border-stone-200/60 space-y-8">
                <div className="flex justify-between items-end">
                  <div className="space-y-2">
                    <h3 className="text-2xl font-semibold tracking-tight">Step 2: Map Columns</h3>
                    <p className="text-stone-500">Connect your CSV headers to our dashboard schema.</p>
                  </div>
                  <div className="w-64">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-400 mb-2">Dashboard Name</label>
                    <input 
                      type="text"
                      value={dashboardName}
                      onChange={(e) => setDashboardName(e.target.value)}
                      placeholder="Enter dashboard name..."
                      className="w-full bg-stone-50 border border-stone-200 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 px-4 py-2 text-xs font-bold uppercase tracking-widest text-stone-400">
                    <div>Target Field</div>
                    <div>Source CSV Column</div>
                  </div>
                  <div className="divide-y divide-stone-100 border border-stone-100 rounded-2xl overflow-hidden">
                    {TARGET_SCHEMA.map((target) => (
                      <div key={target.id} className="grid grid-cols-2 gap-4 items-center p-4 bg-white hover:bg-stone-50/50 transition-colors">
                        <div className="space-y-1">
                          <p className="font-medium text-stone-900">{target.label}</p>
                          <p className="text-xs text-stone-400">{target.description}</p>
                        </div>
                        <select 
                          value={mapping[target.id] || ''}
                          onChange={(e) => setMapping(prev => ({ ...prev, [target.id]: e.target.value }))}
                          className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-stone-900"
                        >
                          <option value="">Select column...</option>
                          {csvHeaders.map(header => (
                            <option key={header} value={header}>{header}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-start gap-3">
                    <AlertCircle size={20} className="shrink-0 mt-0.5" />
                    <p className="text-sm font-medium">{error}</p>
                  </div>
                )}

                <div className="flex justify-end gap-4 pt-4">
                  <button 
                    onClick={() => setView('upload')}
                    className="px-6 py-3 rounded-full font-medium text-stone-500 hover:text-stone-900 transition-colors"
                  >
                    Back
                  </button>
                  <button 
                    onClick={handleGenerate}
                    className="inline-flex items-center gap-2 bg-stone-900 text-white px-8 py-3 rounded-full font-medium hover:bg-stone-800 transition-all shadow-lg shadow-stone-200"
                  >
                    Generate Dashboard
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'loading' && (
            <motion.div 
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white rounded-[32px] p-20 shadow-sm border border-stone-200/60 flex flex-col items-center justify-center gap-8 text-center"
            >
              <div className="relative">
                <Loader2 className="w-20 h-20 animate-spin text-stone-900" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Settings2 size={32} className="text-stone-300" />
                </div>
              </div>
              <div className="space-y-3">
                <h3 className="text-2xl font-semibold tracking-tight">Building your dashboard</h3>
                <p className="text-stone-500 max-w-xs mx-auto">
                  We're creating the Google Sheet, setting permissions, and configuring calculated fields.
                </p>
              </div>
            </motion.div>
          )}

          {view === 'success' && (
            <motion.div 
              key="success"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[32px] p-16 shadow-sm border border-stone-200/60 text-center space-y-10"
            >
              <div className="w-24 h-24 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 size={48} />
              </div>
              <div className="space-y-3">
                <h3 className="text-3xl font-semibold tracking-tight">Dashboard Ready!</h3>
                <p className="text-stone-500 text-lg">Your retail analytics dashboard has been generated.</p>
              </div>
              <button 
                onClick={handleOpenDashboard}
                className="inline-flex items-center gap-3 bg-stone-900 text-white px-12 py-5 rounded-full font-bold text-lg hover:bg-stone-800 transition-all hover:scale-105 shadow-2xl shadow-stone-200"
              >
                🚀 Open Your Dashboard
                <ArrowRight size={24} />
              </button>

              {saveWarning && (
                <div className="bg-amber-50 border border-amber-100 p-6 rounded-[24px] flex items-start gap-4 text-left max-w-md mx-auto">
                  <div className="w-6 h-6 bg-amber-200 rounded-full flex items-center justify-center text-amber-700 font-bold text-xs flex-shrink-0">!</div>
                  <p className="text-sm text-amber-800 leading-relaxed">
                    <strong>Note:</strong> Dashboard created successfully, but we couldn't save it to your history. Please bookmark the link if you want to access it later.
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {view === 'nps' && (
            <motion.div 
              key="nps"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-[32px] p-16 shadow-sm border border-stone-200/60 text-center space-y-12"
            >
              <div className="space-y-4">
                <div className="w-16 h-16 bg-stone-100 rounded-2xl flex items-center justify-center mx-auto text-stone-400">
                  <Star size={32} />
                </div>
                <h3 className="text-3xl font-semibold tracking-tight">How was the experience?</h3>
                <p className="text-stone-500">How likely are you to recommend Lean Dashboard to a colleague?</p>
              </div>

              <div className="flex justify-between gap-2 max-w-xl mx-auto">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                  <button
                    key={score}
                    onClick={() => setNpsScore(score)}
                    className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold transition-all ${
                      npsScore === score 
                        ? 'bg-stone-900 text-white scale-110 shadow-lg' 
                        : 'bg-stone-50 text-stone-400 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    {score}
                  </button>
                ))}
              </div>

              <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-stone-400 max-w-xl mx-auto px-2">
                <span>Not Likely</span>
                <span>Very Likely</span>
              </div>

              {npsScore !== null && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-6 pt-4"
                >
                  <div className="max-w-md mx-auto">
                    <textarea 
                      value={npsComment}
                      onChange={(e) => setNpsComment(e.target.value)}
                      placeholder="Any feedback for us? (Optional)"
                      className="w-full bg-stone-50 border border-stone-200 rounded-2xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/10 min-h-[100px]"
                    />
                  </div>
                  <button 
                    disabled={isSubmittingFeedback}
                    onClick={() => submitFeedback('NPS')}
                    className="bg-stone-900 text-white px-10 py-4 rounded-full font-semibold hover:bg-stone-800 transition-all disabled:opacity-50"
                  >
                    {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}

          {view === 'profile' && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-12"
            >
              {/* User Dashboards */}
              <div className="bg-white rounded-[32px] p-10 shadow-sm border border-stone-200/60 space-y-8">
                <div className="flex justify-between items-center">
                  <h3 className="text-2xl font-semibold tracking-tight">Your Dashboards</h3>
                  <button 
                    onClick={() => setView('upload')}
                    className="text-sm font-bold uppercase tracking-wider text-stone-400 hover:text-stone-900 transition-colors"
                  >
                    Create New
                  </button>
                </div>

                <div className="space-y-4">
                  {userDashboards.length === 0 ? (
                    <div className="text-center py-12 text-stone-400 italic">
                      No dashboards created yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-100 border border-stone-100 rounded-2xl overflow-hidden">
                      {userDashboards.map((db, idx) => (
                        <div key={idx} className="flex justify-between items-center p-6 bg-white hover:bg-stone-50/50 transition-colors">
                          <div className="space-y-1">
                            <p className="font-medium text-stone-900">{db.dashboard_name}</p>
                            <p className="text-xs text-stone-400">
                              {db.created_at ? (
                                new Date(db.created_at.value || db.created_at).toLocaleDateString()
                              ) : 'Unknown date'}
                            </p>
                          </div>
                          <a 
                            href={db.magic_link} 
                            target="_blank" 
                            className="text-stone-900 hover:scale-110 transition-transform"
                          >
                            <ArrowRight size={20} />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Brand Assets */}
              <div className="bg-white rounded-[32px] p-10 shadow-sm border border-stone-200/60 space-y-8">
                <div className="flex justify-between items-center">
                  <div className="space-y-1">
                    <h3 className="text-2xl font-semibold tracking-tight">Brand Assets</h3>
                    <p className="text-stone-400 text-sm">Generate and download your official app logo.</p>
                  </div>
                  <ImageIcon className="text-stone-200 w-8 h-8" />
                </div>

                <div className="flex flex-col items-center justify-center p-12 border-2 border-dashed border-stone-100 rounded-[24px] bg-stone-50/30 gap-6">
                  {generatedLogo ? (
                    <div className="space-y-6 text-center">
                      <div className="bg-white p-8 rounded-2xl shadow-xl border border-stone-100 max-w-[200px] mx-auto">
                        <img src={generatedLogo} alt="App Logo" className="w-full h-auto" />
                      </div>
                      <button 
                        onClick={downloadLogo}
                        className="inline-flex items-center gap-2 bg-stone-900 text-white px-6 py-3 rounded-full font-bold text-sm hover:bg-stone-800 transition-all"
                      >
                        <Download size={16} />
                        Download PNG
                      </button>
                      <button 
                        onClick={generateLogo}
                        className="block w-full text-xs text-stone-400 hover:text-stone-900 transition-colors"
                      >
                        Regenerate Logo
                      </button>
                    </div>
                  ) : (
                    <div className="text-center space-y-6">
                      <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center mx-auto text-stone-300">
                        <ImageIcon size={32} />
                      </div>
                      <div className="space-y-2">
                        <p className="text-stone-500 font-medium">No logo generated yet</p>
                        <p className="text-xs text-stone-400 max-w-[240px]">Use our AI to create a minimalist, professional logo for your deployment.</p>
                      </div>
                      <button 
                        onClick={generateLogo}
                        disabled={isGeneratingLogo}
                        className="bg-stone-900 text-white px-8 py-3 rounded-full font-bold text-sm hover:bg-stone-800 transition-all disabled:opacity-50 flex items-center gap-2 mx-auto"
                      >
                        {isGeneratingLogo ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon size={16} />}
                        {isGeneratingLogo ? 'Generating...' : 'Generate Logo'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Write to Us */}
              <div className="bg-stone-900 rounded-[32px] p-10 shadow-xl text-white space-y-8">
                <div className="space-y-2">
                  <h3 className="text-2xl font-semibold tracking-tight">Write to us</h3>
                  <p className="text-stone-400">Have a detailed request or found a bug? Let us know.</p>
                </div>

                <div className="space-y-6">
                  <textarea 
                    value={detailedFeedback}
                    onChange={(e) => setDetailedFeedback(e.target.value)}
                    placeholder="Describe your feedback in detail..."
                    className="w-full bg-stone-800 border border-stone-700 rounded-2xl p-6 text-sm focus:outline-none focus:ring-2 focus:ring-white/10 min-h-[200px] text-white placeholder:text-stone-500"
                  />
                  <button 
                    disabled={isSubmittingFeedback || !detailedFeedback.trim()}
                    onClick={() => submitFeedback('Detailed')}
                    className="w-full bg-white text-stone-900 py-4 rounded-full font-bold hover:bg-stone-100 transition-all disabled:opacity-50"
                  >
                    {isSubmittingFeedback ? 'Sending...' : 'Send Feedback'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="max-w-5xl mx-auto px-6 py-12 border-t border-stone-200 flex flex-col md:flex-row justify-between items-center gap-6 text-sm text-stone-400">
        <div className="flex items-center gap-4">
          <p>© 2026 Lean Dashboard Generator.</p>
          <div className="w-1 h-1 bg-stone-200 rounded-full" />
          <p>Powered by Looker Studio Linking API</p>
        </div>
        <div className="flex gap-8">
          <a href="#" className="hover:text-stone-900 transition-colors">Privacy</a>
          <a href="#" className="hover:text-stone-900 transition-colors">Terms</a>
          <a href="#" className="hover:text-stone-900 transition-colors">Help</a>
        </div>
      </footer>
    </div>
  );
}
