import React, { useEffect, useState } from 'react';
import { Page } from '../../types';
import { Icon } from '../../components/Icon';
import './GuideMain.css';

interface GuideMainProps {
  setPage: (page: Page) => void;
}

export const GuideMain: React.FC<GuideMainProps> = ({ setPage }) => {
  const [liveImage, setLiveImage] = useState<string | null>(null);
  const [liveLoc, setLiveLoc] = useState<{lat: number, lng: number} | null>(null);
  const [lastUpdate, setLastUpdate] = useState<string>("");

  // ஒவ்வொரு 2 வினாடிக்கும் டேட்டாவை பெறுதல் (Polling)
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch('http://localhost:5000/api/device/live');
        const data = await res.json();
        
        if (data.image) setLiveImage(data.image);
        if (data.location) setLiveLoc(data.location);
        if (data.updatedAt) setLastUpdate(new Date(data.updatedAt).toLocaleTimeString());
        
      } catch (err) {
        console.error("Guide Sync Error", err);
      }
    }, 2000); // 2 Seconds

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="gm-container">
      <header className="gm-header">
        <button onClick={() => setPage(Page.GUIDE_LOGIN)}><Icon name="arrowLeft" className="gm-back-button-icon" /></button>
        <div>
            <h1 className="gm-header-title">Monitoring Alex</h1>
            <p style={{fontSize: '0.7rem', color: '#4ade80', margin: 0}}>Live • Last update: {lastUpdate}</p>
        </div>
        <div className="gm-online-indicator-container">
          <div className="gm-online-dot"></div>
        </div>
      </header>

      <main className="gm-main">
        {/* 1. LIVE VIDEO FEED */}
        <div>
          <h2 className="gm-section-title">Live View</h2>
          <div className="gm-card" style={{ height: '250px' }}>
             {liveImage ? (
                <img src={liveImage} className="gm-video" alt="Live Feed" style={{width:'100%', height:'100%', objectFit:'cover'}} />
             ) : (
                <div className="gm-card-error"><p>Waiting for video feed...</p></div>
             )}
          </div>
        </div>

        {/* 2. LIVE LOCATION TRACKING (Google Maps Embed) */}
        <div>
          <h2 className="gm-section-title">Real-time Tracking</h2>
          <div className="gm-card" style={{ height: '300px', padding: 0, overflow: 'hidden' }}>
            {liveLoc ? (
               <iframe 
                 width="100%" 
                 height="100%" 
                 frameBorder="0" 
                 style={{border:0}}
                 src={`https://maps.google.com/maps?q=${liveLoc.lat},${liveLoc.lng}&z=15&output=embed`}
                 allowFullScreen
               ></iframe>
            ) : (
               <div className="gm-location-loading">
                  <div className="gm-spinner"></div>
                  <p>Locating user...</p>
               </div>
            )}
          </div>
          {liveLoc && (
              <p style={{textAlign:'center', fontSize:'0.8rem', color:'#888', marginTop:'5px'}}>
                  Lat: {liveLoc.lat.toFixed(5)}, Lng: {liveLoc.lng.toFixed(5)}
              </p>
          )}
        </div>
      </main>

      <footer className="gm-footer">
        <button className="gm-footer-button">
          <Icon name="microphone" className="gm-footer-icon" /> <span>Speak</span>
        </button>
        <button onClick={() => setPage(Page.GUIDE_AI_CHAT)} className="gm-footer-button">
          <Icon name="sparkles" className="gm-footer-icon" /> <span>AI Chat</span>
        </button>
        <button onClick={() => setPage(Page.ADD_PERSON)} className="gm-footer-button">
          <Icon name="userPlus" className="gm-footer-icon" /> <span>Add Face</span>
        </button>
        <button onClick={() => setPage(Page.HISTORY)} className="gm-footer-button">
          <Icon name="clock" className="gm-footer-icon" /> <span>History</span>
        </button>
      </footer>
    </div>
  );
};