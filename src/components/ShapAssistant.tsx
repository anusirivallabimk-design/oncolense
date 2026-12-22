import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Sparkles,
  FileImage,
  X,
  Square,
  CheckCircle2,
  MessageCircleQuestion,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context';
import { Badge, Btn, Card } from './ui';
import type { LabReportAnalysis, ShapLocal } from '../types';

interface Props {
  model?: string;
  localShap?: ShapLocal | null;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function ShapAssistant({ model, localShap }: Props) {
  const { toast, guard } = useApp();

  // Image upload & camera state
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reportText, setReportText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<LabReportAnalysis | null>(null);

  // Voice Q&A + Speaker state
  const recRef = useRef<SpeechRecLike | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chat, setChat] = useState<{ q: string; a: string }[]>([]);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopStream();
      window.speechSynthesis?.cancel();
      recRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (previewUrl) {
      return () => URL.revokeObjectURL(previewUrl);
    }
  }, [previewUrl]);

  const setFile = (f: File) => {
    setSelectedFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const openCamera = async () => {
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Camera API is not supported in this browser.');
      setCamOpen(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCamOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      toast('Camera permission denied or no camera found.', 'err');
      setCamError('Could not access camera. Please allow camera permission in your browser settings.');
      setCamOpen(true);
    }
  };

  const closeCamera = () => {
    stopStream();
    setCamOpen(false);
    setCamError(null);
  };

  const capturePhoto = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `lab_report_${Date.now()}.jpg`, { type: 'image/jpeg' });
        setFile(file);
        closeCamera();
        toast('Lab report photo captured!', 'ok');
      },
      'image/jpeg',
      0.9
    );
  };

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) {
      toast('Speaker (Speech Synthesis) is not supported in this browser.', 'info');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    utter.pitch = 1.04;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const runAnalyze = async () => {
    if (guard()) return;
    if (!selectedFile && !reportText.trim()) {
      toast('Upload or capture a lab report image, or paste report text.', 'info');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.explainLabReport(selectedFile, reportText, model || undefined);
      setAnalysis(res);
      toast('Lab report analyzed with SHAP!', 'ok');
      if (autoSpeak && res.spoken_summary) speak(res.spoken_summary);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setAnalyzing(false);
    }
  };

  const askQuestion = async (rawQ?: string) => {
    const q = (rawQ ?? question).trim();
    if (!q || guard()) return;
    setAsking(true);
    try {
      const res = await api.askShap({
        question: q,
        model: model || undefined,
        lab_report_context: analysis?.summary,
        local_shap_context: localShap ?? undefined,
      });
      setChat((c) => [{ q, a: res.answer }, ...c].slice(0, 8));
      setQuestion('');
      if (autoSpeak) speak(res.answer);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setAsking(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      toast('Microphone speech recognition is supported in Chrome / Edge.', 'info');
      return;
    }
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setQuestion(transcript);
        askQuestion(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      toast('Could not hear voice input. Check microphone permission.', 'err');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <Card className="mt-4 bg-gradient-to-br from-lilac/35 via-card/90 to-ice/45">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-accent via-pink/85 to-cyan text-white shadow-pastel">
            <Sparkles size={18} />
          </div>
          <div>
            <h3 className="font-semibold text-ink">SHAP Lab Report Scanner & Voice Assistant</h3>
            <p className="text-xs text-mut">
              Upload or capture a lab report, ask questions by microphone, and hear explanations out loud.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-mut">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="accent-accent"
            />
            Auto-speak
          </label>
          {speaking && (
            <Btn v="pink" onClick={stopSpeaking} className="py-1.5 text-xs">
              <VolumeX size={14} />
              Stop Speaker
            </Btn>
          )}
        </div>
      </div>

      {/* Upload + Camera + Text panel */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setFile(f);
              }}
            />
            <Btn v="ghost" onClick={() => fileRef.current?.click()} className="text-xs">
              <Upload size={14} />
              Upload Lab Report Image
            </Btn>
            <Btn v="pink" onClick={openCamera} className="text-xs">
              <Camera size={14} />
              Use Camera
            </Btn>
          </div>

          {previewUrl ? (
            <div className="relative overflow-hidden rounded-2xl border border-lavender/40 bg-card/80 p-2">
              <img src={previewUrl} alt="Uploaded lab report" className="max-h-48 w-full rounded-xl object-contain" />
              <button
                onClick={() => {
                  setSelectedFile(null);
                  setPreviewUrl(null);
                }}
                className="absolute right-3 top-3 rounded-full bg-card/90 p-1 text-rose shadow"
                aria-label="Remove image"
              >
                <X size={14} />
              </button>
              <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-mut">
                <FileImage size={12} className="text-accent" />
                {selectedFile?.name}
              </div>
            </div>
          ) : (
            <div className="grid h-28 place-items-center rounded-2xl border border-dashed border-lavender/50 bg-card/45 text-center text-xs text-mut">
              <div>
                <FileImage size={20} className="mx-auto mb-1 text-accent" />
                Upload a PNG/JPG/WEBP lab report or snap one with your camera.
              </div>
            </div>
          )}

          <textarea
            rows={3}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            placeholder="Optional: paste/type lab report lines (e.g. ER positive, PR positive, HER2 negative, Ki-67 24%, EZH2 high, KRT6B low)..."
            className="w-full text-xs"
          />

          <Btn onClick={runAnalyze} disabled={analyzing} className="w-full">
            <Sparkles size={15} />
            {analyzing ? 'Analyzing with SHAP…' : 'Explain Lab Report with SHAP'}
          </Btn>
        </div>

        {/* Analysis output + Voice Q&A */}
        <div className="flex flex-col gap-3">
          {analysis ? (
            <div className="rounded-2xl border border-lavender/40 bg-card/85 p-4 text-xs">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <CheckCircle2 size={14} className="text-ok" />
                  SHAP Report Explanation ({analysis.model})
                </span>
                <Btn v="ghost" onClick={() => speak(analysis.spoken_summary)} className="py-1 text-[11px]">
                  <Volume2 size={13} className={speaking ? 'animate-pulse text-pink' : 'text-accent'} />
                  Speak
                </Btn>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-ink">{analysis.summary}</p>
              {analysis.findings.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {analysis.findings.map((f) => (
                    <Badge key={f.marker} color={f.shap_importance ? '#9B7CF6' : '#F472B6'}>
                      {f.marker}
                      {f.detected_value ? ` (${f.detected_value})` : ''}
                      {f.shap_importance !== null && f.shap_importance !== undefined ? ` · ${f.shap_importance.toFixed(3)}` : ''}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-lavender/35 bg-card/60 p-4 text-xs text-mut">
              Upload a lab report or ask a question below using your <b>microphone</b> or keyboard. SHAP answers out loud using your speaker.
            </div>
          )}

          {/* Voice / Text Ask bar */}
          <div className="rounded-2xl border border-lavender/40 bg-card/85 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
              <MessageCircleQuestion size={14} className="text-pink" />
              Ask SHAP Assistant
              {listening && (
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-blush px-2 py-0.5 text-[10px] font-semibold text-pink animate-pulse">
                  Listening…
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition ${
                  listening
                    ? 'bg-gradient-to-r from-pink to-rose text-white shadow-pastel animate-pulse'
                    : 'border border-lavender/45 bg-lilac/50 text-accent hover:bg-lilac'
                }`}
                aria-label={listening ? 'Stop microphone' : 'Ask with microphone'}
                title="Ask by voice"
              >
                {listening ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && askQuestion()}
                placeholder="Ask e.g. 'What are the top genes?' or 'Explain this sample'…"
                className="flex-1 text-xs"
              />
              <Btn onClick={() => askQuestion()} disabled={asking || !question.trim()} className="py-2 text-xs">
                <Send size={14} />
              </Btn>
            </div>

            {chat.length > 0 && (
              <div className="mt-3 max-h-48 space-y-2 overflow-auto">
                {chat.map((m, idx) => (
                  <div key={idx} className="rounded-xl border border-lavender/25 bg-lilac/25 p-2.5 text-xs">
                    <div className="font-semibold text-accent">You: {m.q}</div>
                    <div className="mt-1 flex items-start justify-between gap-2 text-ink">
                      <span>{m.a}</span>
                      <button
                        type="button"
                        onClick={() => speak(m.a)}
                        className="shrink-0 rounded-lg p-1 text-pink hover:bg-blush"
                        aria-label="Read answer aloud"
                        title="Play answer"
                      >
                        <Volume2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Camera modal */}
      {camOpen && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-lavender/50 bg-card p-5 shadow-pastel-lg">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-display font-bold text-ink">Capture Lab Report</h4>
              <button onClick={closeCamera} className="rounded-xl p-1 text-mut hover:bg-lilac/50">
                <X size={18} />
              </button>
            </div>
            {camError ? (
              <p className="rounded-2xl bg-blush p-4 text-sm text-rose">{camError}</p>
            ) : (
              <>
                <div className="overflow-hidden rounded-2xl border border-lavender/35 bg-black/90">
                  <video ref={videoRef} autoPlay playsInline muted className="max-h-80 w-full object-contain" />
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <Btn v="ghost" onClick={closeCamera}>
                    Cancel
                  </Btn>
                  <Btn onClick={capturePhoto}>
                    <Square size={14} />
                    Capture Photo
                  </Btn>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
