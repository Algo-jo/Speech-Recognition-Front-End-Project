import React, { useState, useRef, useEffect } from 'react';
import { Header } from './components/Header';
import { MicrophonePermissionPage } from './components/MicrophonePermissionPage';
import { SentenceOptionPage } from './components/SentenceOptionPage';
import { PracticeSection } from './components/PracticeSection';
import { ResultSection } from './components/ResultSection';
import { PRACTICE_SENTENCES } from './data/sentences';
import { PracticeSentence, RecordingState } from './types';
import { assessPronunciationApi } from './services/api';

export default function App() {
  const [sentences, setSentences] = useState<PracticeSentence[]>(PRACTICE_SENTENCES);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
  const [currentView, setCurrentView] = useState<'permission' | 'sentences' | 'practice' | 'results'>('permission');
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [transcript, setTranscript] = useState<string>('');
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState<number>(0);

  const currentSentence = sentences[currentSentenceIndex] || sentences[0];

  // Media & Recognition references
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Clean up object URLs and active timers
  useEffect(() => {
    return () => {
      if (audioBlobUrl) {
        URL.revokeObjectURL(audioBlobUrl);
      }
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [audioBlobUrl]);

  // Start recording
  const handleStartRecording = async () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    setTranscript('');
    if (audioBlobUrl) {
      URL.revokeObjectURL(audioBlobUrl);
      setAudioBlobUrl(null);
    }
    audioBlobRef.current = null;
    setRecordedDuration(0);
    setRecordingState('recording');

    // 1. Web SpeechRecognition API for real live speech-to-text transcript (no dummy data)
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const piece = event.results[i]?.[0]?.transcript?.trim();
            if (piece) {
              parts.push(piece);
            }
          }
          const realTranscript = parts.join(' ').trim();
          setTranscript(realTranscript);
        };

        recognition.onerror = () => {
          // Do not inject dummy transcript on recognition errors
        };

        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // SpeechRecognition unavailable; leave transcript empty until real input
      }
    }

    // 2. Web Audio MediaRecorder for real microphone voice capture
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          audioBlobRef.current = audioBlob;
          const url = URL.createObjectURL(audioBlob);
          setAudioBlobUrl(url);

          // Stop mic tracks cleanly
          stream.getTracks().forEach((track) => track.stop());
        };

        mediaRecorder.start();
        mediaRecorderRef.current = mediaRecorder;
      } catch {
        // Microphone access denied or unavailable
      }
    }

    // Track recorded seconds
    const startTime = Date.now();
    recordingTimerRef.current = setInterval(() => {
      setRecordedDuration(Math.round((Date.now() - startTime) / 1000));
    }, 1000);
  };

  // Stop recording
  const handleStopRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    setRecordingState('recorded');
  };

  // Reset / Retry session (resets state cleanly without page reload)
  const handleRetry = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (audioBlobUrl) {
      URL.revokeObjectURL(audioBlobUrl);
      setAudioBlobUrl(null);
    }
    audioBlobRef.current = null;

    setTranscript('');
    setRecordedDuration(0);
    setRecordingState('idle');
  };

  // Analyze Pronunciation -> Transitions to Results Page View
  const handleAnalyze = async () => {
    if (recordingState === 'recording') {
      handleStopRecording();
    }

    setRecordingState('analyzing');

    const finalTranscript = transcript.trim();

    // Call API integration service
    const assessment = await assessPronunciationApi({
      targetSentenceId: currentSentence.id,
      targetText: currentSentence.text,
      transcript: finalTranscript,
      audioBlob: audioBlobRef.current,
      durationSeconds: recordedDuration,
    });

    // Update current sentence with any dynamic assessment attributes
    setSentences((prev) =>
      prev.map((s, idx) =>
        idx === currentSentenceIndex
          ? {
              ...s,
              overallScore: assessment.overallScore,
              correctCount: assessment.correctWordCount,
              incorrectCount: assessment.incorrectWordCount,
              aiSummary: assessment.assessmentSummary,
              words: assessment.words,
            }
          : s
      )
    );

    setRecordingState('result');
    // Transition to the Results Page view
    setCurrentView('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSentence = (sentence: PracticeSentence) => {
    const idx = sentences.findIndex((s) => s.id === sentence.id);
    if (idx !== -1) {
      setCurrentSentenceIndex(idx);
    }
    handleRetry();
    setCurrentView('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePracticeAgain = () => {
    handleRetry();
    setCurrentView('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAllowMicrophone = () => {
    setCurrentView('sentences');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateHome = () => {
    if (currentView === 'permission') return;
    handleRetry();
    setCurrentView('sentences');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#131f24] flex flex-col font-sans text-white overflow-x-hidden">
      {/* Navbar with Logo and App Name flushed left - Clickable to return to Sentence Options Home */}
      <Header onNavigateHome={handleNavigateHome} />

      {/* Main Content Area */}
      <main className="flex-1 w-full px-6 sm:px-8">
        {currentView === 'permission' && (
          <MicrophonePermissionPage onAllow={handleAllowMicrophone} />
        )}

        {currentView === 'sentences' && (
          <SentenceOptionPage
            sentences={sentences}
            onSelectSentence={handleSelectSentence}
          />
        )}

        {currentView === 'practice' && (
          <PracticeSection
            sentence={currentSentence}
            recordingState={recordingState}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            onRetry={handleRetry}
            onAnalyze={handleAnalyze}
            transcript={transcript}
            audioBlobUrl={audioBlobUrl}
            recordedDuration={recordedDuration}
          />
        )}

        {currentView === 'results' && (
          <ResultSection
            sentence={currentSentence}
            onPracticeAgain={handlePracticeAgain}
            onNavigateHome={handleNavigateHome}
          />
        )}
      </main>
    </div>
  );
}
