// @todo the milestone contract puts the page-frame, section and hero parts in this one module, which every page imports from
/* eslint-disable @eslint-react/no-multi-comp */
import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import buttonStyles from '@internal/docusaurus-theme/github-button.module.css';

import styles from './styles.module.css';

interface ISectionProps {
  children: ReactNode;
  className?: string;
  label?: string;
}

interface IHeroProps {
  eyebrow: string;
  title: ReactNode;
  pitch: string;
  children?: ReactNode;
  aside?: ReactNode;
  pitchWidth?: '60ch' | '62ch';
}

export const PageFrame = ({ children }: { children: ReactNode }): ReactNode => (
  <div className={styles.frame} data-page-frame="">
    {children}
  </div>
);

export const Section = ({ children, className, label }: ISectionProps): ReactNode => (
  <section
    aria-label={label}
    className={className === undefined ? styles.section : `${styles.section} ${className}`}
    data-section=""
  >
    {children}
  </section>
);

export const SectionLabel = ({ children }: { children: ReactNode }): ReactNode => (
  <h2 className={styles.label} data-section-label="">
    {children}
  </h2>
);

export const Hero = ({
  eyebrow,
  title,
  pitch,
  children,
  aside,
  pitchWidth = '62ch',
}: IHeroProps): ReactNode => {
  const text = (
    <div>
      <div className={styles.eyebrow} data-hero-eyebrow="">
        {eyebrow}
      </div>
      <h1 className={styles.title}>{title}</h1>
      <p
        className={styles.pitch}
        data-hero-pitch=""
        style={{ maxWidth: aside === undefined ? pitchWidth : '30ch' }}
      >
        {pitch}
      </p>
      {children}
    </div>
  );

  return (
    <section
      className={
        aside === undefined
          ? `${styles.section} ${styles.hero}`
          : `${styles.section} ${styles.hero} ${styles.split}`
      }
      data-hero=""
      data-section=""
    >
      {text}
      {aside}
    </section>
  );
};

export const HeroActions = ({ children }: { children: ReactNode }): ReactNode => (
  <div className={styles.actions} data-hero-actions="">
    {children}
  </div>
);

export const HeroAction = ({ to, children }: { to: string; children: ReactNode }): ReactNode => (
  <Link className={`${buttonStyles.githubButton} ${styles.action}`} to={to}>
    {children}
  </Link>
);
