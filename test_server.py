#!/usr/bin/env python3
"""
Server Diagnostic Tool
Tests if the API server can start and respond correctly.
"""

import socket
import subprocess
import sys
import time

import requests


def check_port_in_use(port=5000):
    """Check if a port is already in use."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('localhost', port)) == 0

def test_endpoint(url, timeout=2):
    """Test if an endpoint is accessible."""
    try:
        response = requests.get(url, timeout=timeout)
        return True, response.status_code, response.json()
    except requests.exceptions.ConnectionError:
        return False, None, None
    except Exception as e:
        return False, None, str(e)

def test_imports():
    """Test if all required modules can be imported."""
    print("Testing imports...")
    results = {}
    
    try:
        import flask
        results['flask'] = ('✓', 'Flask imported successfully')
    except ImportError as e:
        results['flask'] = ('✗', f'Flask import failed: {e}')
    
    try:
        import numpy
        results['numpy'] = ('✓', f'NumPy version: {numpy.__version__}')
    except ImportError as e:
        results['numpy'] = ('✗', f'NumPy import failed: {e}')
    
    try:
        import scipy
        results['scipy'] = ('✓', f'SciPy version: {scipy.__version__}')
    except ImportError as e:
        results['scipy'] = ('✗', f'SciPy import failed: {e}')
    
    try:
        import tensorflow
        results['tensorflow'] = ('✓', f'TensorFlow version: {tensorflow.__version__}')
    except ImportError as e:
        results['tensorflow'] = ('✗', f'TensorFlow import failed: {e}')
    
    try:
        from backend import indices
        results['backend_indices'] = ('✓', 'indices module imported')
    except ImportError as e:
        results['backend_indices'] = ('✗', f'indices import failed: {e}')
    
    try:
        from backend import lst_calculator
        results['backend_lst'] = ('✓', 'lst_calculator module imported')
    except ImportError as e:
        results['backend_lst'] = ('✗', f'lst_calculator import failed: {e}')
    
    try:
        from backend import uhs_detector
        results['backend_uhs'] = ('✓', 'uhs_detector module imported')
    except ImportError as e:
        results['backend_uhs'] = ('✗', f'uhs_detector import failed: {e}')
    
    try:
        from backend import cnn_model
        results['backend_cnn'] = ('✓', 'cnn_model module imported')
    except ImportError as e:
        results['backend_cnn'] = ('✗', f'cnn_model import failed: {e}')
    
    return results

def main():
    print("=" * 60)
    print("🔍 API Server Diagnostic Tool")
    print("=" * 60)
    
    # Test 1: Check port
    print("\n📡 Port Check:")
    port = 5000
    if check_port_in_use(port):
        print(f"   ✓ Port {port} is in use - server might already be running")
    else:
        print(f"   ✗ Port {port} is free - no server detected")
    
    # Test 2: Test imports
    print("\n📦 Import Tests:")
    import_results = test_imports()
    for module, (status, message) in import_results.items():
        print(f"   {status} {module}: {message}")
    
    # Test 3: If server is running, test endpoints
    print("\n🌐 Endpoint Tests:")
    if check_port_in_use(port):
        print(f"   Testing http://localhost:{port}/api/status...")
        success, status_code, response = test_endpoint(f'http://localhost:{port}/api/status')
        if success:
            print(f"   ✓ Server responding! Status: {status_code}")
            print(f"   Response: {response}")
        else:
            print(f"   ✗ Server not responding: {response}")
    else:
        print("   ℹ️ Server not running - skipping endpoint tests")
    
    # Summary
    print("\n" + "=" * 60)
    print("📋 Summary:")
    
    issues = []
    if not check_port_in_use(port):
        issues.append("- Server is not running on port 5000")
    
    failed_imports = [m for m, (s, _) in import_results.items() if s == '✗']
    if failed_imports:
        issues.append(f"- Failed imports: {', '.join(failed_imports)}")
    
    if issues:
        print("⚠️ Issues found:")
        for issue in issues:
            print(f"   {issue}")
        print("\n💡 Suggestions:")
        if not check_port_in_use(port):
            print("   1. Start the server with: python backend/api.py")
            print("   2. Make sure virtual env is activated: source uhi_env/bin/activate")
        if failed_imports:
            print("   3. Install missing dependencies: pip install -r requirements.txt")
    else:
        print("✅ All tests passed! Server should be accessible at http://localhost:5000")
    
    print("=" * 60)

if __name__ == "__main__":
    main()

