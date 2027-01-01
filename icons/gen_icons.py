import zlib, struct, math, sys
def png(path, n):
    S=3; N=n*S
    bg=(31,122,90); fg=(255,255,255)
    cx=N/2+N*0.09; cy=N/2
    R=N*0.27; w=N*0.07
    rows=[]
    def inside(x,y):
        dx=x-cx*0.98; dy=y-cy
        d=math.hypot(dx,dy)
        if R-w/2<=d<=R+w/2 and dx< R*0.35: # open on right
            ang=math.degrees(math.atan2(dy,dx))
            if abs(ang)>40 or dx<0: return True
        for yy in (cy-R*0.22, cy+R*0.22):
            if abs(y-yy)<w*0.4 and cx-R*1.0<=x<=cx+R*0.35: return True
        return False
    mask=[[inside(x,y) for x in range(N)] for y in range(N)] if False else None
    raw=bytearray()
    for j in range(n):
        raw.append(0)
        for i in range(n):
            c=0
            for sy in range(S):
                for sx in range(S):
                    if inside(i*S+sx,j*S+sy): c+=1
            a=c/(S*S)
            raw+=bytes(int(bg[k]*(1-a)+fg[k]*a) for k in range(3))
    def ch(t,d):
        c=struct.pack(">I",len(d))+t+d
        return c+struct.pack(">I",zlib.crc32(t+d))
    open(path,"wb").write(b"\x89PNG\r\n\x1a\n"+ch(b"IHDR",struct.pack(">IIBBBBB",n,n,8,2,0,0,0))+ch(b"IDAT",zlib.compress(bytes(raw),9))+ch(b"IEND",b""))
for n in (180,192,512): png(f"icons/icon-{n}.png",n)

