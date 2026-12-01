#include <cmath>
#include <iostream>
using namespace std;
#define EXP(x, y) std::pow(static_cast<double>(x), static_cast<double>(y))

long long compute(long long a, long long b, long long m) {
    if (m == 1) return 0;
    if (b == 0) return 1 % m;
    long long val = static_cast<long long>(EXP(a, b) + 0.5);
    return val % m;
}

int main() {
    int t;
    if (!(cin >> t)) return 0;
    while (t--) {
        long long a, b, m;
        cin >> a >> b >> m;
        cout << compute(a, b, m) << "\n";
    }
    return 0;
}
