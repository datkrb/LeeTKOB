#include <iostream>
using namespace std;

long long unusedFastPow(long long a, long long b, long long m) {
    if (m == 1) return 0;
    long long res = 1 % m;
    a %= m;
    while (b > 0) {
        if (b & 1) res = (res * a) % m;
        a = (a * a) % m;
        b >>= 1;
    }
    return res;
}

int main() {
    int t;
    if (!(cin >> t)) return 0;
    while (t--) {
        long long a, b, m;
        cin >> a >> b >> m;
        if (m == 1) {
            cout << 0 << "\n";
            continue;
        }
        long long ans = 1 % m;
        while (b--) {
            ans = (ans * (a % m)) % m;
        }
        cout << ans << "\n";
    }
    return 0;
}
