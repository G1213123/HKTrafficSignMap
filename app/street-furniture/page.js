import { Suspense } from 'react';
import Navbar from '../components/Navbar';
import StreetFurnitureViewer from './StreetFurnitureViewer';
import './street-furniture.css';

export const metadata = {
  title: 'Street Furniture 3D Viewer - Road Sign Factory',
  description: 'Interactive 3D parametric viewer for Hong Kong Highways Department street furniture standard drawings.',
};

export default function StreetFurniturePage() {
  return (
    <>
      <Navbar />
      <Suspense fallback={<div style={{ paddingTop: '110px', textAlign: 'center' }}>Loading 3D viewer...</div>}>
        <StreetFurnitureViewer />
      </Suspense>
    </>
  );
}
