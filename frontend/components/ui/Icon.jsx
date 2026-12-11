'use client';
import { icons } from 'lucide-react';
import { ItemArt, hasArt } from './ItemArt';

const ALIAS = { bandage: 'Cross', pipe: 'Cylinder', tape: 'Disc', salt: 'Container', bug: 'Bug', 'cup-soda': 'CupSoda', 'brick-wall': 'BrickWall' };
const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

/** Lucide icon by kebab or Pascal name, with a safe fallback. */
export function Icon({ name, size = 20, className = '', strokeWidth = 2, ...rest }) {
  if (hasArt(name)) return <ItemArt icon={name} size={Math.round(size * 1.35)} className={className} />; // catalogue item pictures
  const key = name ? (ALIAS[name] || (name.includes('-') || name[0] === name[0].toLowerCase() ? pascal(name) : name)) : 'Package';
  const C = icons[key] || icons.Package;
  return <C size={size} strokeWidth={strokeWidth} className={className} {...rest} />;
}

/** A catalogue item: its drawn picture when it has one, else a line icon at about half the size. */
export function ItemIcon({ icon, size = 40, className = '' }) {
  if (hasArt(icon)) return <ItemArt icon={icon} size={size} className={className} />;
  return <Icon name={icon} size={Math.round(size * 0.5)} className={className} />;
}
