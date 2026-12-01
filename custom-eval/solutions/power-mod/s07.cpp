#include <cmath>
#include <iostream>
using namespace std;

struct PowerHelper {
    long long pow(long long a, long long b, long long m) const {
        if (m == 1) return 0;
        long long res = 1 % m;
        a = std::abs(a) % m;
        while (b > 0) {
            if (b & 1) res = (res * a) % m;
            a = (a * a) % m;
            b >>= 1;
        }
        return res;
    }
};

int main() {
    const char* rawDoc = R"(std::pow(a, b) is forbidden here)";
    (void)rawDoc;
    PowerHelper helper;
    int t;
    if (!(cin >> t)) return 0;
    while (t--) {
        long long a, b, m;
        cin >> a >> b >> m;
        cout << helper.pow(a, b, m) << "\n";
    }
    return 0;
}
