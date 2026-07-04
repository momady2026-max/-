
import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ZoomModalProps {
  imageUrl: string | null; 
  onClose: () => void;
}

const ZoomModal: React.FC<ZoomModalProps> = ({ imageUrl, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (imageUrl) {
      document.body.style.overflow = 'hidden'; // Prevent scrolling on background
      document.addEventListener('keydown', handleEscapeKey);
    } else {
      document.body.style.overflow = ''; // Restore scrolling
    }

    return () => {
      document.body.style.overflow = ''; // Ensure overflow is reset on unmount
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75 p-4 no-print"
      onClick={(e) => {
        // Close if clicking on the overlay, not the image itself
        if (modalRef.current && e.target === modalRef.current) {
          onClose();
        }
      }}
    >
      <div className="relative max-w-full max-h-full bg-white rounded-lg shadow-xl overflow-hidden flex items-center justify-center">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-2 rounded-full bg-white text-slate-700 hover:bg-slate-100 transition-colors z-10"
          aria-label="إغلاق"
        >
          <X size={20} />
        </button>
        <img
          src={imageUrl}
          alt="صورة مكبرة"
          className="max-w-full max-h-[90vh] object-contain cursor-default" // Use max-h for responsiveness
        />
      </div>
    </div>
  );
};

export default ZoomModal;