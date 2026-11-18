import React from 'react';

interface FilterChipProps {
  label: string;
  count: number;
  active?: boolean;
  color?: string;
  onClick?: () => void;
}

export function FilterChip({ label, count, active, color, onClick }: FilterChipProps) {
  return (
    <button
      onClick={onClick}
      className={`
        inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium
        transition-all duration-200 border
        ${active 
          ? 'bg-main text-white border-main shadow-sm' 
          : 'bg-white text-slate-700 border-slate-200 hover:border-main/50 hover:bg-slate-50'
        }
      `}
    >
      {color && (
        <span 
          className="w-2 h-2 rounded-full" 
          style={{ backgroundColor: color }}
        />
      )}
      <span>{label}</span>
      <span className={`
        px-1.5 py-0.5 rounded-full text-xs
        ${active ? 'bg-white/20' : 'bg-slate-100 text-slate-600'}
      `}>
        {count}
      </span>
    </button>
  );
}
