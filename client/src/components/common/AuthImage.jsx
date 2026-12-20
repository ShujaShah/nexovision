import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchFile } from '../../services/api';

// Uploaded files need the auth token, which a plain <img src> cannot send
const AuthImage = ({ path, alt, ...props }) => {
  const imgRef = useRef(null);
  const { data: blob } = useQuery({
    queryKey: ['file', path],
    queryFn: () => fetchFile(path),
    enabled: !!path,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    imgRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  // key: never leave the previous scan on screen while the next one loads
  return <img key={path} ref={imgRef} alt={alt} {...props} />;
};

export default AuthImage;
