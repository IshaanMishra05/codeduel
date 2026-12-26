"""Independent Python solutions for the five starter problems."""
solutions={
    "Signal Streak":"""n=int(input())
a=list(map(int,input().split()))
best=cur=1
for i in range(1,n):
    cur=cur+1 if a[i]>a[i-1] else 1
    best=max(best,cur)
print(best)""",
    "Bracket Relay":"""s=[]
valid=True
for c in input():
    if c in '([': s.append(c)
    elif not s or s.pop()!=('(' if c==')' else '['): valid=False; break
print('VALID' if valid and not s else 'INVALID')""",
    "Repeat Window":"""left=best=0
last={}
for i,c in enumerate(input()):
    left=max(left,last.get(c,-1)+1)
    last[c]=i
    best=max(best,i-left+1)
print(best)""",
    "Cache Budget":"""b,n=map(int,input().split())
a=list(map(int,input().split()))
reach={0}
for x in a: reach|={v+x for v in reach if v+x<=b}
print(max(reach))""",
    "Relay Hops":"""n,m,s,t=map(int,input().split())
g=[[] for _ in range(n)]
for _ in range(m):
    a,b=map(int,input().split());g[a].append(b);g[b].append(a)
q=[s];d={s:0}
for u in q:
    for v in g[u]:
        if v not in d:d[v]=d[u]+1;q.append(v)
print(d.get(t,-1))"""}
