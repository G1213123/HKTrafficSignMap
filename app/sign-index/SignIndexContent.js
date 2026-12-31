'use client';
import { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SignGallery from '../components/SignGallery';
import { useI18n } from '../components/I18nProvider';
import './gallery.css';

export default function SignIndexContent() {
  const { t } = useI18n();
  const [lastUpdate, setLastUpdate] = useState('');

  useEffect(() => {
    fetch('/lastRun.json')
      .then(res => res.json())
      .then(data => setLastUpdate(data.lastRun))
      .catch(e => console.error('Failed to load last run time:', e));
  }, []);

  return (
    <>
      <Navbar />

      <section className="gallery-page" style={{ paddingTop: '120px' }}>
        <div className="container">
          <div className="page-header">
            <h1 style={{ marginBottom: '0.5rem' }}>{t('Index')} - Traffic Signs, Road Markings & Street Furniture</h1>
            <p className="muted" style={{ marginBottom: '0.2rem' }}>{t('Browse, preview and download CT174/51 traffic signs, road markings and HyD standard street furniture 3D models.')}</p>
            <p style={{ fontSize: '0.85rem', color: '#6c757d', margin: '0' }}>
              {t('Data provided by')} <a href="https://data.gov.hk/" target="_blank" rel="noreferrer" style={{ color: '#0056b3', textDecoration: 'underline' }}>DATA.GOV.HK</a> &amp; <a href="https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/index.html" target="_blank" rel="noreferrer" style={{ color: '#0056b3', textDecoration: 'underline' }}>HyD Standard Drawings</a>. <a href="#data-disclaimer" style={{ color: '#0056b3', textDecoration: 'underline', cursor: 'pointer' }}>{t('Disclaimer')}</a>.
            </p>
            {lastUpdate && (
                <p style={{ fontSize: '0.85rem', color: '#6c757d', margin: '0', marginTop: '0.2rem' }}>
                    {t('Last Update') || 'Last Update'} : {lastUpdate}
                </p>
            )}
          </div>

          <SignGallery />
          
          <div id="data-disclaimer" className="csdi-disclaimer" style={{ 
            marginTop: '40px', 
            padding: '24px', 
            background: '#f8f9fa', 
            borderRadius: '8px',
            border: '1px solid #e9ecef',
            color: '#6c757d',
            fontSize: '0.85rem'
          }}>
            <h3 style={{ fontSize: '1rem', color: '#495057', marginBottom: '12px', display: 'flex', alignItems: 'center' }}>
              <i className="fas fa-info-circle" style={{ marginRight: '8px', color: '#0d6efd' }}></i>
              {t('Disclaimer')}
            </h3>
            <p style={{ margin: 0 }}>
              {t('CSDI Disclaimer Content')}
            </p>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}