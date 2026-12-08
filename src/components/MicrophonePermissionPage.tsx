import React, { useState } from 'react';
import { Mic, Loader2 } from 'lucide-react';

interface MicrophonePermissionPageProps {
  onAllow: () => void;
}

export const MicrophonePermissionPage: React.FC<MicrophonePermissionPageProps> = ({
  onAllow,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);

  const handleAllowClick = async () => {
    setIsRequesting(true);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      // Proceed smoothly even if mic prompt is dismissed or unsupported in sandbox
    } finally {
      setIsRequesting(false);
      onAllow();
    }
  };

  return (
    <div className="min-h-[calc(100vh-88px)] w-full flex flex-col items-center justify-center py-8 px-4 text-center">
      <div className="max-w-md w-full flex flex-col items-center gap-7">
        {/* App-styled Microphone Icon */}
        <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-[#ffc800] text-[#131f24] flex items-center justify-center shadow-2xl border-b-8 border-[#cc9f00]">
          <Mic className="w-14 h-14 sm:w-16 sm:h-16 text-[#131f24]" />
        </div>

        {/* Title & Short Description */}
        <div className="flex flex-col items-center gap-3">
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            Allow Microphone Use
          </h1>
          <p className="text-sm sm:text-base text-[#afbbcf] font-medium leading-relaxed">
            PitchPerfect needs access to your microphone to listen to your speech and analyze your pronunciation.
          </p>
        </div>

        {/* Single Action Button: Allow */}
        <div className="w-full flex justify-center pt-2">
          <button
            type="button"
            onClick={handleAllowClick}
            disabled={isRequesting}
            className="min-w-[240px] sm:min-w-[280px] px-8 py-4 rounded-2xl text-sm sm:text-base font-black uppercase tracking-wider bg-[#ffc800] hover:bg-[#e5b400] text-[#131f24] border-b-6 border-[#cc9f00] active:translate-y-1.5 active:border-b-2 cursor-pointer transition-all shadow-2xl flex items-center justify-center gap-2.5 disabled:opacity-75"
          >
            {isRequesting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#131f24]" />
                <span>Allowing...</span>
              </>
            ) : (
              <span>Allow</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
